"""The one way this repo downloads anything: ask only for what changed, keep the raw file, record the request."""
import hashlib
import re
import urllib.error
import urllib.request
from pathlib import Path
from typing import NamedTuple
from urllib.parse import urlsplit

USER_AGENT = "civic-data-collector/0.1 (+https://shiningbeaconmedia.com)"  # names the project, so a site can reach us
SECRET = re.compile(r"(?i)\b(api_key|apikey|key|token)=[^&\s]+")


class Fetched(NamedTuple):
    id: int        # fetch_log row of the download the file came from
    path: Path     # the raw file in the archive
    changed: bool  # False when the server said the file is the one we already hold


def redact(text):
    """Replace the value of any key or token in a URL or message."""
    return SECRET.sub(lambda m: f"{m.group(1)}=REDACTED", text)


def _archive_path(archive_dir, source_id, url):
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


def fetch(con, source_id, url, archive_dir):
    """Download url into the archive unless the server says our copy is current.

    Commits the open transaction so the fetch_log row survives a later failure.
    Raises urllib.error.HTTPError or URLError after recording the failure.
    """
    path = _archive_path(archive_dir, source_id, url)
    last = con.execute("SELECT id, last_modified, etag, sha256 FROM fetch_log WHERE url = %s AND status = 200 AND loaded_from IS NULL ORDER BY id DESC LIMIT 1",
                       (redact(url),)).fetchone()
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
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
