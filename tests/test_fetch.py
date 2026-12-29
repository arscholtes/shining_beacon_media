import hashlib
import os
import time
import urllib.error

import pytest


@pytest.fixture
def source(con):
    from sbm_data.db import add_source

    add_source(con, "example", "Example source", None)
    con.commit()
    return "example"


def log(con):
    return con.execute("SELECT url, status, bytes, sha256, archive_path, error FROM fetch_log ORDER BY id").fetchall()


def test_a_fetch_saves_the_file_and_records_it(con, source, web, tmp_path):
    from sbm_data.fetch import fetch

    served, base = web
    (served / "list.xml").write_bytes(b"<votes/>")

    got = fetch(con, source, f"{base}/list.xml", tmp_path / "archive")

    assert got.changed and got.path.read_bytes() == b"<votes/>"
    assert tmp_path / "archive" in got.path.parents
    assert log(con) == [(f"{base}/list.xml", 200, 8, hashlib.sha256(b"<votes/>").hexdigest(), str(got.path), None)]


def test_an_unchanged_file_is_not_downloaded_again(con, source, web, tmp_path):
    from sbm_data.fetch import fetch

    served, base = web
    (served / "list.xml").write_bytes(b"<votes/>")
    first = fetch(con, source, f"{base}/list.xml", tmp_path / "archive")

    second = fetch(con, source, f"{base}/list.xml", tmp_path / "archive")

    assert not second.changed and second.path == first.path and second.path.read_bytes() == b"<votes/>"
    assert [row[1:3] for row in log(con)] == [(200, 8), (304, None)]


def test_a_changed_file_is_downloaded_again(con, source, web, tmp_path):
    from sbm_data.fetch import fetch

    served, base = web
    (served / "list.xml").write_bytes(b"<votes/>")
    fetch(con, source, f"{base}/list.xml", tmp_path / "archive")
    (served / "list.xml").write_bytes(b"<votes><vote/></votes>")
    later = time.time() + 5
    os.utime(served / "list.xml", (later, later))

    got = fetch(con, source, f"{base}/list.xml", tmp_path / "archive")

    assert got.changed and got.path.read_bytes() == b"<votes><vote/></votes>"


def test_a_failed_fetch_is_an_error_and_stays_on_record(con, source, web, tmp_path, database_url):
    import psycopg

    from sbm_data.fetch import fetch

    _, base = web
    with pytest.raises(urllib.error.HTTPError):
        fetch(con, source, f"{base}/missing.xml", tmp_path / "archive")
    con.rollback()

    with psycopg.connect(database_url) as other:
        rows = other.execute("SELECT status, error FROM public_record.fetch_log").fetchall()
    assert len(rows) == 1 and rows[0][0] == 404 and "404" in rows[0][1]


def test_a_request_that_gets_no_answer_is_an_error_and_stays_on_record(con, source, web, refuse, tmp_path):
    from sbm_data.fetch import fetch

    _, base = web
    refuse["/silent.xml"] = None

    with pytest.raises(urllib.error.URLError):
        fetch(con, source, f"{base}/silent.xml", tmp_path / "archive")

    rows = log(con)
    assert len(rows) == 1 and rows[0][1] is None and rows[0][5]


def test_a_key_in_the_address_never_reaches_the_log_or_the_disk(con, source, web, tmp_path):
    from sbm_data.fetch import fetch

    served, base = web
    (served / "list.xml").write_bytes(b"<votes/>")

    got = fetch(con, source, f"{base}/list.xml?api_key=hunter2&page=1", tmp_path / "archive")
    with pytest.raises(urllib.error.HTTPError):
        fetch(con, source, f"{base}/missing.xml?api_key=hunter2", tmp_path / "archive")

    assert "hunter2" not in str(got.path)
    assert "hunter2" not in repr(log(con))
    assert log(con)[0][0] == f"{base}/list.xml?api_key=REDACTED&page=1"


class _NoValidators(__import__("http.server").server.SimpleHTTPRequestHandler):
    """Serves files the way the House Clerk does: no Last-Modified, no ETag."""

    def send_header(self, name, value):
        if name != "Last-Modified":
            super().send_header(name, value)


def test_identical_bytes_from_a_server_with_no_change_headers_count_as_unchanged(con, source, tmp_path):
    import functools, http.server, threading

    from sbm_data.fetch import fetch

    served = tmp_path / "served"
    served.mkdir()
    (served / "roll001.xml").write_bytes(b"<rollcall-vote/>")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_NoValidators, directory=str(served)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/roll001.xml"
    try:
        first = fetch(con, source, url, tmp_path / "archive")
        second = fetch(con, source, url, tmp_path / "archive")
        (served / "roll001.xml").write_bytes(b"<rollcall-vote><x/></rollcall-vote>")
        third = fetch(con, source, url, tmp_path / "archive")
    finally:
        server.shutdown()

    assert first.changed and not second.changed and second.id == first.id
    assert third.changed and third.id != first.id
    assert [row[1] for row in log(con)] == [200, 200, 200]


class _RecordsAgent(__import__("http.server").server.SimpleHTTPRequestHandler):
    """Serves files and keeps the User-Agent of every request in `agents`."""
    agents = []

    def do_GET(self):
        self.agents.append(self.headers["User-Agent"])
        super().do_GET()


def test_every_request_names_the_project_and_links_its_website(con, source, tmp_path):
    import functools, http.server, threading

    from sbm_data.fetch import CRAWLER_AGENT, fetch

    served = tmp_path / "served"
    served.mkdir()
    (served / "list.xml").write_bytes(b"<votes/>")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_RecordsAgent, directory=str(served)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        fetch(con, source, f"http://127.0.0.1:{server.server_port}/list.xml", tmp_path / "archive")
        fetch(con, source, f"http://127.0.0.1:{server.server_port}/list.xml", tmp_path / "archive", agent=CRAWLER_AGENT)
    finally:
        server.shutdown()

    assert _RecordsAgent.agents == ["civic-data-collector/0.1 (+https://shiningbeaconmedia.com)",
                                    "Mozilla/5.0 (compatible; civic-data-collector/0.1; +https://shiningbeaconmedia.com)"]


class _RecordsPath(__import__("http.server").server.SimpleHTTPRequestHandler):
    """Serves files and keeps the path and query of every request in `asked`."""
    asked = []

    def do_GET(self):
        self.asked.append(self.path)
        super().do_GET()


# A source whose own cache answers an address with a stale copy is asked at an address that cache has never seen.
def test_a_fresh_fetch_asks_an_address_no_cache_has_seen_and_records_the_one_it_was_given(con, source, tmp_path):
    import functools, http.server, threading

    from sbm_data.fetch import fetch

    served = tmp_path / "served"
    served.mkdir()
    (served / "posts").write_bytes(b'[{"id": 1}]')
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_RecordsPath, directory=str(served)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/posts?per_page=3"
    try:
        first = fetch(con, source, url, tmp_path / "archive", fresh=True)
        second = fetch(con, source, url, tmp_path / "archive", fresh=True)
    finally:
        server.shutdown()

    assert len(_RecordsPath.asked) == 2 and len(set(_RecordsPath.asked)) == 2
    assert all(path.startswith("/posts?per_page=3&") for path in _RecordsPath.asked)
    assert [row[0] for row in log(con)] == [url, url]
    assert first.path == second.path and not second.changed
