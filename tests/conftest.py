import http.server
import os
import sys
import threading
from pathlib import Path

import psycopg
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

FIXTURES = Path(__file__).parent / "fixtures"
SOURCES = FIXTURES / "sources"
SOURCES_2027 = FIXTURES / "sources-2027"  # the day after the 120th Congress convenes
ROSTER = FIXTURES / "members.json"
SCHEMAS = ("public_record", "editorial")


@pytest.fixture(autouse=True)
def no_healthchecks(monkeypatch):
    """Unsets the healthchecks.io address for every test, so a run in a test never pings the real service, whatever the shell holds."""
    monkeypatch.delenv("SBM_HEALTHCHECKS_URL", raising=False)
    monkeypatch.delenv("SBM_HEALTHCHECKS_PREFIX", raising=False)


@pytest.fixture
def database_url():
    """URL of an empty test database; every schema this repo owns is dropped first."""
    url = os.environ["SBM_TEST_DATABASE_URL"]
    with psycopg.connect(url, autocommit=True) as admin:
        for schema in SCHEMAS:
            admin.execute(f"DROP SCHEMA IF EXISTS {schema} CASCADE")
    return url


@pytest.fixture
def con(database_url):
    from sbm_data.db import connect

    connection = connect(database_url)
    yield connection
    connection.close()


class _Served(http.server.SimpleHTTPRequestHandler):
    """Serves files from its folder, except a path in `refuse`: answered with that status, or not at all for None. Takes
    any POST, keeping its path and body in `posted`, and answers 200 unless the path is refused."""

    def __init__(self, *args, refuse, posted, **kwargs):
        self.refuse = refuse  # set first: the base class handles the whole request inside its __init__
        self.posted = posted
        super().__init__(*args, **kwargs)

    def do_GET(self):
        if self.path not in self.refuse:
            return super().do_GET()
        if self.refuse[self.path] is not None:
            self.send_error(self.refuse[self.path])
        # None sends nothing: the connection closes unanswered, as a server that never replies looks to the client

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        self.posted.append((self.path, body))
        if self.path not in self.refuse:
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"OK")
        elif self.refuse[self.path] is not None:
            self.send_error(self.refuse[self.path])


@pytest.fixture
def posted():
    """What the `web` server was sent by POST, in order, as (path with its query, body)."""
    return []


@pytest.fixture
def refuse():
    """Paths the `web` server refuses, as {path: status}: a status such as 403 or 429 answers with it; None closes the
    connection with no answer."""
    return {}


@pytest.fixture
def web(tmp_path, refuse, posted):
    """A local web server. Returns (directory it serves, its base URL)."""
    served = tmp_path / "served"
    served.mkdir()
    handler = lambda *a: _Served(*a, directory=str(served), refuse=refuse, posted=posted)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield served, f"http://127.0.0.1:{server.server_port}"
    server.shutdown()
