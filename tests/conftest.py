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
SERVE = object()  # _Served._refusal's answer for a request served as usual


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
    """Serves files from its folder, except a path in `refuse`: answered with that status, or not at all for None, or for
    a list, with each of its statuses in turn and then as usual. Takes any POST, keeping its path and body in `posted`,
    and answers 200 unless the path is refused."""

    def __init__(self, *args, refuse, posted, **kwargs):
        self.refuse = refuse  # set first: the base class handles the whole request inside its __init__
        self.posted = posted
        super().__init__(*args, **kwargs)

    def _refusal(self):
        """Returns how this request is refused: a status, None for no answer, or SERVE when it is served as usual."""
        if self.path not in self.refuse:
            return SERVE
        refusal = self.refuse[self.path]
        if not isinstance(refusal, list):
            return refusal
        return refusal.pop(0) if refusal else SERVE

    def do_GET(self):
        refusal = self._refusal()
        if refusal is SERVE:
            return super().do_GET()
        if refusal is not None:
            self.send_error(refusal)
        # None sends nothing: the connection closes unanswered, as a server that never replies looks to the client

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        self.posted.append((self.path, body))
        refusal = self._refusal()
        if refusal is SERVE:
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"OK")
        elif refusal is not None:
            self.send_error(refusal)


@pytest.fixture
def posted():
    """What the `web` server was sent by POST, in order, as (path with its query, body)."""
    return []


@pytest.fixture
def refuse():
    """Paths the `web` server refuses, as {path: status}: a status such as 403 or 429 answers with it; None closes the
    connection with no answer; a list such as [400] answers each in turn, then serves the file."""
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
