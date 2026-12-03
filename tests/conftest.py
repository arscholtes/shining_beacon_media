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
    """Serves files from its folder, except a path in `refuse`: answered with that status, or not at all for None."""

    def __init__(self, *args, refuse, **kwargs):
        self.refuse = refuse  # set first: the base class handles the whole request inside its __init__
        super().__init__(*args, **kwargs)

    def do_GET(self):
        if self.path not in self.refuse:
            return super().do_GET()
        if self.refuse[self.path] is not None:
            self.send_error(self.refuse[self.path])
        # None sends nothing: the connection closes unanswered, as a server that never replies looks to the client


@pytest.fixture
def refuse():
    """Paths the `web` server refuses, as {path: status}: a status such as 403 or 429 answers with it; None closes the
    connection with no answer."""
    return {}


@pytest.fixture
def web(tmp_path, refuse):
    """A local web server. Returns (directory it serves, its base URL)."""
    served = tmp_path / "served"
    served.mkdir()
    handler = lambda *a: _Served(*a, directory=str(served), refuse=refuse)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield served, f"http://127.0.0.1:{server.server_port}"
    server.shutdown()
