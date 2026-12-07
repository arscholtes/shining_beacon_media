"""The image that serves the live site: built from the code, settings read at start, and nothing from development in it.

The tests marked `image` build and run it, so they need Docker and run from the Mac: `pytest -m image`."""
import http.client
import shlex
import socket
import subprocess
import time
import tomllib
import urllib.error
import urllib.request
import uuid

import psycopg
import pytest
import yaml

from conftest import ROOT, ROSTER, SOURCES
from sbm_data.preflight import DEV_SERVER

DOCKERFILE = ROOT / "web" / "Dockerfile.production"
FLY = ROOT / "web" / "fly.toml"
POSTGRES = "postgres:18"
PORT = 3210
ADMIN_HOST = "admin.localhost"
SETTINGS = ("DATABASE_URL", "SITE_URL", "ADMIN_URL", "MAIL_DELIVERY")


def site_service():
    """Returns compose.yaml's service for the production image."""
    return yaml.safe_load((ROOT / "compose.yaml").read_text())["services"]["site"]


def fly():
    """Returns Fly's settings for the site."""
    return tomllib.loads(FLY.read_text())


def test_the_production_image_runs_from_compose_only_when_asked_for():
    assert site_service()["profiles"] == ["production"]
    assert site_service()["build"] == {"context": "./web", "dockerfile": "Dockerfile.production"}


def test_the_production_service_holds_its_own_code_and_is_published_to_this_machine_only():
    assert "volumes" not in site_service()
    assert all(port.startswith("127.0.0.1:") for port in site_service()["ports"])


def test_no_setting_is_written_into_the_image():
    text = DOCKERFILE.read_text()
    for name in SETTINGS:
        assert f"ENV {name}" not in text, f"{name} is baked into the image"


def test_fly_runs_the_site_in_the_app_and_region_that_exist():
    assert fly()["app"] == "shining-beacon-media"
    assert fly()["primary_region"] == "iad"
    assert fly()["build"]["dockerfile"] == "Dockerfile.production"


def test_fly_sends_visitors_to_the_port_the_site_listens_on_and_only_over_https():
    assert fly()["http_service"]["internal_port"] == PORT
    assert fly()["http_service"]["force_https"] is True


def test_fly_holds_no_setting_that_belongs_in_its_secrets():
    assert not set(fly().get("env", {})) & {"DATABASE_URL"}


def docker(*args, check=True, timeout=900):
    """Runs a docker command and returns the finished process, output as text."""
    return subprocess.run(["docker", *args], capture_output=True, text=True, check=check, timeout=timeout)


def free_port():
    """Returns a port on this machine nothing is listening on."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def answer(url):
    """Returns (status, body) for a page."""
    try:
        with urllib.request.urlopen(url, timeout=30) as response:
            return response.status, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


def wait_until(ready, what, seconds=60):
    """Calls `ready` until it returns something true; fails with `what` when it never does."""
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        try:
            found = ready()
            if found:
                return found
        except (OSError, psycopg.OperationalError, subprocess.CalledProcessError):
            pass
        time.sleep(0.5)
    pytest.fail(f"{what} was not ready after {seconds} seconds")


@pytest.fixture(scope="module")
def image():
    """The production image, built from this checkout. Returns its tag."""
    tag = f"sbm-site-test:{uuid.uuid4().hex[:8]}"
    docker("build", "--file", str(DOCKERFILE), "--tag", tag, str(ROOT / "web"))
    yield tag
    docker("rmi", "--force", tag, check=False)


@pytest.fixture(scope="module")
def store():
    """A throwaway Postgres holding the sample record. Returns (the Docker network it is on, its address on that
    network, a member's id)."""
    from sbm_data import build
    from sbm_data.db import connect

    name = f"sbm-image-test-{uuid.uuid4().hex[:8]}"
    port = free_port()
    docker("network", "create", name)
    docker("run", "--detach", "--name", name, "--network", name, "--network-alias", "db",
           "--publish", f"127.0.0.1:{port}:5432", "--env", "POSTGRES_USER=sbm", "--env", "POSTGRES_DB=sbm",
           "--env", "POSTGRES_HOST_AUTH_METHOD=trust", POSTGRES)
    try:
        here = f"postgresql://sbm@127.0.0.1:{port}/sbm"
        con = wait_until(lambda: connect(here), "the test database")
        build.run(con, SOURCES, ROSTER, today="2026-11-23")
        con.commit()
        member = con.execute("SELECT person_id FROM term WHERE end_date IS NULL OR end_date > '2026-11-23' LIMIT 1").fetchone()[0]
        con.close()
        yield name, "postgresql://sbm@db/sbm", member
    finally:
        docker("rm", "--force", "--volumes", name, check=False)
        docker("network", "rm", name, check=False)


@pytest.fixture(scope="module")
def site(image, store):
    """The image running against the sample record, after Fly's release command. Returns (container name, base URL,
    a member's id)."""
    network, database, member = store
    settings = ["--env", f"DATABASE_URL={database}", "--env", "SITE_URL=http://localhost", "--env", f"ADMIN_URL=http://{ADMIN_HOST}", "--env", "MAIL_DELIVERY=console"]
    release = shlex.split(fly()["deploy"]["release_command"])
    docker("run", "--rm", "--network", network, *settings, image, *release)
    name = f"sbm-site-test-{uuid.uuid4().hex[:8]}"
    port = free_port()
    docker("run", "--detach", "--name", name, "--network", network, "--publish", f"127.0.0.1:{port}:{PORT}", *settings, image)
    try:
        base = f"http://127.0.0.1:{port}"
        wait_until(lambda: answer(base + "/about")[0], "the site")
        yield name, base, member
    finally:
        docker("rm", "--force", name, check=False)


@pytest.mark.image
def test_the_front_page_and_a_member_page_answer(site):
    _, base, member = site
    assert answer(base + "/")[0] == 200
    assert answer(f"{base}/members/{member}")[0] == 200


@pytest.mark.image
def test_no_page_carries_the_development_server(site):
    _, base, member = site
    for path in ("/", f"/members/{member}"):
        assert DEV_SERVER not in answer(base + path)[1], f"{path} was served by the development server"


@pytest.mark.image
def test_the_admin_address_is_the_one_given_at_start(site):
    _, base, _ = site
    assert answer(base + "/admin")[0] == 404
    asked = http.client.HTTPConnection(base.removeprefix("http://"), timeout=30)
    asked.request("GET", "/", headers={"Host": ADMIN_HOST})
    response = asked.getresponse()
    assert response.status == 307
    assert response.getheader("Location") == f"http://{ADMIN_HOST}/admin"
    asked.close()


@pytest.mark.image
def test_the_site_answers_over_ipv4_and_ipv6(site):
    name, _, _ = site
    for address in ("127.0.0.1", "[::1]"):
        asked = docker("exec", name, "node", "-e",
                       f"fetch('http://{address}:{PORT}/about').then(r => console.log(r.status))", check=False)
        assert asked.stdout.strip() == "200", f"nothing answers on {address}: {asked.stderr[-300:]}"


@pytest.mark.image
def test_the_site_runs_as_production_and_not_as_root(site):
    name, _, _ = site
    assert docker("exec", name, "printenv", "NODE_ENV").stdout.strip() == "production"
    assert docker("exec", name, "id", "-u").stdout.strip() != "0"


@pytest.mark.image
def test_the_release_command_created_the_readers_tables(site, store):
    network, _, _ = store
    found = docker("exec", network, "psql", "-U", "sbm", "-tAc",
                   "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'reader'").stdout.strip()
    assert int(found) > 0


@pytest.mark.image
def test_without_a_database_address_the_site_stops_instead_of_serving(image):
    run = docker("run", "--rm", "--env", "SITE_URL=http://localhost", "--env", f"ADMIN_URL=http://{ADMIN_HOST}", "--env", "MAIL_DELIVERY=console", image,
                 check=False, timeout=60)
    assert run.returncode != 0
    assert "DATABASE_URL" in run.stdout + run.stderr
