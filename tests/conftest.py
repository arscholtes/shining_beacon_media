import http.server
import json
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
    """Serves files from its folder, except a path in `refuse`: answered with that status, or not at all for None. A POST
    is kept in `posted` and answered with the JSON file at its path, as an API answers."""

    def __init__(self, *args, refuse, posted, **kwargs):
        self.refuse, self.posted = refuse, posted  # set first: the base class handles the whole request inside its __init__
        super().__init__(*args, **kwargs)

    def _refused(self):
        """Answers a refused path and returns True, or returns False for a path served as usual."""
        if self.path not in self.refuse:
            return False
        if self.refuse[self.path] is not None:
            self.send_error(self.refuse[self.path])
        # None sends nothing: the connection closes unanswered, as a server that never replies looks to the client
        return True

    def do_GET(self):
        if not self._refused():
            super().do_GET()

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.posted.append({"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items()}, "body": body})
        if self._refused():
            return
        answer = Path(self.translate_path(self.path)).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(answer)))
        self.end_headers()
        self.wfile.write(answer)


@pytest.fixture
def refuse():
    """Paths the `web` server refuses, as {path: status}: a status such as 403 or 429 answers with it; None closes the
    connection with no answer."""
    return {}


@pytest.fixture
def posted():
    """The POSTs the `web` server received, in order: each {"path", "headers" (names in lower case), "body" (parsed JSON)}."""
    return []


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
