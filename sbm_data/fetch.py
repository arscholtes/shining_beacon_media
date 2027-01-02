"""The one way this repo downloads anything: ask only for what changed, keep the raw file, record the request."""
import hashlib
import http.client
import re
import time
import urllib.error
import urllib.request
from datetime import timedelta
from pathlib import Path
from typing import NamedTuple
from urllib.parse import urlsplit

USER_AGENT = "civic-data-collector/0.1 (+https://shiningbeaconmedia.com)"  # names the project, so a site can reach us
CRAWLER_AGENT = "Mozilla/5.0 (compatible; civic-data-collector/0.1; +https://shiningbeaconmedia.com)"  # the form crawlers use, for a host that refuses any other
SECRET = re.compile(r"(?i)\b(api_key|apikey|key|token)=[^&\s]+")
# Forbidden, Too Many Requests, and 407, which some networks answer a server they turn away: a refusal for now, not word that the file is gone.
REFUSED = (403, 407, 429)
# A request that got no answer: urllib leaves these unwrapped once the connection is open.
NO_ANSWER = (TimeoutError, ConnectionError, http.client.HTTPException)
QUIET_LIMIT = timedelta(hours=3)  # how long a source may refuse or ignore every request before a run fails


class Fetched(NamedTuple):
    id: int        # fetch_log row of the download the file came from
    path: Path     # the raw file in the archive
    changed: bool  # False when the server said the file is the one we already hold


def redact(text):
    """Replace the value of any key or token in a URL or message."""
    return SECRET.sub(lambda m: f"{m.group(1)}=REDACTED", text)


def archive_path(archive_dir, source_id, url):
    """Returns where the file at `url` from `source_id` is kept under `archive_dir`, whether or not it has been downloaded."""
    parts = urlsplit(url)
    name = parts.path.strip("/") or "index"
    if parts.query:
        name += "." + hashlib.sha256(parts.query.encode()).hexdigest()[:12]
    return Path(archive_dir) / source_id / parts.netloc.replace(":", "_") / name


def _log(con, source_id, url, **fields):
    row = {"source_id": source_id, "url": redact(url), **fields}
    fetch_id = con.execute(f"INSERT INTO fetch_log ({', '.join(row)}) VALUES ({', '.join(['%s'] * len(row))}) RETURNING id",
                           list(row.values())).fetchone()[0]
    con.commit()
    return fetch_id


def fetch(con, source_id, url, archive_dir, fresh=False, agent=USER_AGENT):
    """Download url into the archive unless the server says our copy is current.

    fresh: ask at the address with a value added that no cache has seen, for a source whose own cache answers stale
    copies. The file is still logged and archived under `url`.
    agent: the name the request gives, USER_AGENT or CRAWLER_AGENT.
    Commits the open transaction so the fetch_log row survives a later failure.
    Raises urllib.error.HTTPError, or URLError when no answer came, after recording the failure.
    """
    path = archive_path(archive_dir, source_id, url)
    last = con.execute("SELECT id, last_modified, etag, sha256 FROM fetch_log WHERE url = %s AND status = 200 AND loaded_from IS NULL ORDER BY id DESC LIMIT 1",
                       (redact(url),)).fetchone()
    asked = f"{url}{'&' if '?' in url else '?'}_={time.time_ns()}" if fresh else url
    request = urllib.request.Request(asked, headers={"User-Agent": agent})
    if last and path.exists():
        if last[1]:
            request.add_header("If-Modified-Since", last[1])
        if last[2]:
            request.add_header("If-None-Match", last[2])
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            body = response.read()
            headers = response.headers
    except urllib.error.HTTPError as e:
        if e.code == 304:
            _log(con, source_id, url, status=304, archive_path=str(path))
            return Fetched(last[0], path, False)
        _log(con, source_id, url, status=e.code, error=redact(str(e)))
        raise
    except urllib.error.URLError as e:
        _log(con, source_id, url, error=redact(str(e)))
        raise
    except NO_ANSWER as e:
        _log(con, source_id, url, error=redact(f"{type(e).__name__}: {e}"))
        raise urllib.error.URLError(e) from e
    sha256 = hashlib.sha256(body).hexdigest()
    seen = {"status": 200, "bytes": len(body), "sha256": sha256, "last_modified": headers.get("Last-Modified"),
            "etag": headers.get("ETag"), "archive_path": str(path)}
    if last and path.exists() and last[3] == sha256:
        # Some servers send no change headers; the same bytes are still the same file.
        _log(con, source_id, url, loaded_from=last[0], **seen)
        return Fetched(last[0], path, False)
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    part.write_bytes(body)
    part.replace(path)
    return Fetched(_log(con, source_id, url, **seen), path, True)


def is_loaded(con, fetch_id):
    """True when the download has already been parsed into the store."""
    return con.execute("SELECT loaded_at IS NOT NULL FROM fetch_log WHERE id = %s", (fetch_id,)).fetchone()[0]


def mark_loaded(con, fetch_id):
    con.execute("UPDATE fetch_log SET loaded_at = now() WHERE id = %s", (fetch_id,))


def refusal(con, source_id, error, quiet_limit=QUIET_LIMIT):
    """Returns a fixed line for a request the source refused or did not answer, such as "refused by www.senate.gov
    (403 Forbidden)" or "no answer from voteview.com", for a run to print and the next run to try again.

    Raises `error` itself for any other failure, and RuntimeError once the source has refused or not answered every request
    for longer than `quiet_limit`: it is down or blocking us. A stretch with no request at all does not count.
    """
    if isinstance(error, urllib.error.HTTPError) and error.code not in REFUSED:
        raise error
    url, quiet = con.execute(
        "SELECT (array_agg(url ORDER BY id DESC))[1], now() - min(requested_at) FROM fetch_log WHERE source_id = %s"
        " AND id > (SELECT coalesce(max(id), 0) FROM fetch_log WHERE source_id = %s AND status <> ALL(%s))",
        (source_id, source_id, list(REFUSED))).fetchone()
    host = urlsplit(url).netloc
    line = f"refused by {host} ({error.code} {error.reason})" if isinstance(error, urllib.error.HTTPError) else f"no answer from {host}"
    if quiet > quiet_limit:
        raise RuntimeError(f"{source_id} has refused or not answered every request for {duration(quiet)}, past the "
                           f"{duration(quiet_limit)} it may: {line}") from error
    return line


def refused_for(con, source_id):
    """Returns how long a source has been turning us away: from its first refusal since it last answered to its latest one."""
    span = con.execute(
        "SELECT max(requested_at) - min(requested_at) FROM fetch_log WHERE source_id = %s AND status = ANY(%s)"
        " AND id > (SELECT coalesce(max(id), 0) FROM fetch_log WHERE source_id = %s AND status <> ALL(%s))",
        (source_id, list(REFUSED), source_id, list(REFUSED))).fetchone()[0]
    return span or timedelta(0)


def duration(span):
    """Returns a timedelta as hours and minutes, the way refusals are reported: "25 h 0 min"."""
    minutes = int(span.total_seconds()) // 60
    return f"{minutes // 60} h {minutes % 60} min"
