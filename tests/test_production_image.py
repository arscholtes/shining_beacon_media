"""The image that serves the live site: built from the code, settings read at start, and nothing from development in it.

The tests marked `image` build and run it, so they need Docker and run from the Mac: `pytest -m image`."""
import html
import http.client
import base64
import re
import shlex
import socket
import subprocess
import time
import tomllib
import urllib.parse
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
STAFF = "staff@example.org"
PASSWORD = "vexing-Cobalt-harbor-93"
GATE = "a-test-value-for-the-gate"
SETTINGS = ("DATABASE_URL", "SITE_URL", "ADMIN_URL", "MAIL_DELIVERY", "SITE_PASSWORD")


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


def test_every_deploy_gives_the_site_the_same_machine():
    assert fly()["vm"] == [{"size": "shared-cpu-2x", "memory": "2gb"}]


def test_fly_holds_no_setting_that_belongs_in_its_secrets():
    assert not set(fly().get("env", {})) & {"DATABASE_URL", "SITE_PASSWORD"}


def test_fly_serves_the_site_only_to_requests_that_came_through_cloudflare():
    assert fly()["env"]["SITE_FRONT"] == "cloudflare"


def test_fly_starts_the_site_open_to_everyone_and_checks_its_health_where_none_is_asked():
    assert fly()["env"]["SITE_ACCESS"] == "open"
    assert [check["path"] for check in fly()["http_service"]["checks"]] == ["/up"]


def test_the_rehearsal_on_this_machine_says_how_the_site_is_reached():
    assert site_service()["environment"]["SITE_ACCESS"] == "open"


def docker(*args, check=True, timeout=900):
    """Runs a docker command and returns the finished process, output as text."""
    return subprocess.run(["docker", *args], capture_output=True, text=True, check=check, timeout=timeout)


def free_port():
    """Returns a port on this machine nothing is listening on."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def answer(url, password=GATE, host=None, cf_ray=None):
    """Returns (status, body, Location header) for one request that follows no redirect. `password=None` sends none;
    `cf_ray` marks the request as Cloudflare marks each one it forwards."""
    address = urllib.parse.urlsplit(url)
    headers = {"CF-Ray": cf_ray} if cf_ray else {}
    if password is not None:
        headers["Authorization"] = "Basic " + base64.b64encode(f"anyone:{password}".encode()).decode()
    if host:
        headers["Host"] = host
    asked = http.client.HTTPConnection(address.netloc, timeout=30)
    asked.request("GET", (address.path or "/") + (f"?{address.query}" if address.query else ""), headers=headers)
    response = asked.getresponse()
    found = response.status, response.read().decode(), response.getheader("Location")
    asked.close()
    return found


def submit(base, path, fields):
    """Fills in and sends the form on `path` that has a password field, as a browser without scripts does. Returns
    (status, Location header, whether a session cookie came back)."""
    page = answer(base + path)[1]
    form = next(f for f in re.findall(r"<form\b.*?</form>", page, re.S) if 'name="password"' in f)
    hidden = {name: value for name, value in re.findall(r'<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?', form)}
    mark = uuid.uuid4().hex
    body = "".join(f'--{mark}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'
                   for name, value in {**hidden, **fields}.items()) + f"--{mark}--\r\n"
    address = urllib.parse.urlsplit(base)
    asked = http.client.HTTPConnection(address.netloc, timeout=30)
    asked.request("POST", path, body=body.encode(), headers={
        "Content-Type": f"multipart/form-data; boundary={mark}", "Origin": base,
        "Authorization": "Basic " + base64.b64encode(f"anyone:{GATE}".encode()).decode()})
    response = asked.getresponse()
    response.read()
    found = response.status, response.getheader("Location"), "sbm_session=" in (response.getheader("Set-Cookie") or "")
    asked.close()
    return found


def picture(url, password=GATE):
    """Returns (status, Content-Type header, the body's bytes) for one request."""
    address = urllib.parse.urlsplit(url)
    headers = {"Authorization": "Basic " + base64.b64encode(f"anyone:{password}".encode()).decode()} if password is not None else {}
    asked = http.client.HTTPConnection(address.netloc, timeout=30)
    asked.request("GET", address.path + (f"?{address.query}" if address.query else ""), headers=headers)
    response = asked.getresponse()
    found = response.status, response.getheader("Content-Type"), response.read()
    asked.close()
    return found


def png_size(data):
    """Returns (width, height) from a PNG's header; fails when the bytes are not a PNG."""
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
    return int.from_bytes(data[16:20]), int.from_bytes(data[20:24])


def head_tag(page, name):
    """Returns the content of the page's <meta> tag with that property or name; fails when the page has none."""
    found = re.search(rf'<meta (?:property|name)="{re.escape(name)}" content="([^"]*)"', page)
    assert found, f"the page has no {name} tag"
    return html.unescape(found.group(1))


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
    settings = ["--env", f"DATABASE_URL={database}", "--env", "SITE_URL=http://localhost", "--env", f"ADMIN_URL=http://{ADMIN_HOST}", "--env", "MAIL_DELIVERY=console",
                "--env", f"ADMIN_STAFF={STAFF}", "--env", "SITE_ACCESS=password", "--env", f"SITE_PASSWORD={GATE}"]
    release = shlex.split(fly()["deploy"]["release_command"])
    docker("run", "--rm", "--network", network, *settings, image, *release)
    name = f"sbm-site-test-{uuid.uuid4().hex[:8]}"
    port = free_port()
    docker("run", "--detach", "--name", name, "--network", network, "--publish", f"127.0.0.1:{port}:{PORT}", *settings, image)
    try:
        base = f"http://127.0.0.1:{port}"
        wait_until(lambda: answer(base + "/up")[0] == 200, "the site")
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
    status, _, location = answer(base + "/", host=ADMIN_HOST)
    assert (status, location) == (307, f"http://{ADMIN_HOST}/admin")


@pytest.mark.image
def test_a_reader_creates_an_account_and_signs_in_with_its_password(site):
    _, base, _ = site
    reader = {"email": f"reader-{uuid.uuid4().hex[:8]}@example.org", "password": PASSWORD}
    assert submit(base, "/sign-up", reader) == (303, "/start", True)
    assert submit(base, "/sign-in", reader) == (303, "/start", True)
    assert submit(base, "/sign-in", {**reader, "password": PASSWORD + "x"}) == (303, "/sign-in?refused=1", False)


@pytest.mark.image
def test_creating_an_account_is_refused_for_a_short_password_a_taken_address_and_a_staff_address(site):
    _, base, _ = site
    taken = f"reader-{uuid.uuid4().hex[:8]}@example.org"
    assert submit(base, "/sign-up", {"email": taken, "password": PASSWORD})[2]
    assert submit(base, "/sign-up", {"email": "new@example.org", "password": "too-short"}) == (303, "/sign-up?problem=short", False)
    assert submit(base, "/sign-up", {"email": taken, "password": PASSWORD}) == (303, "/sign-up?problem=taken", False)
    assert submit(base, "/sign-up", {"email": STAFF, "password": PASSWORD}) == (303, "/sign-up?problem=taken", False)


@pytest.mark.image
def test_the_emailed_link_is_offered_to_staff_and_not_on_the_public_site(site):
    _, base, _ = site
    assert "Email me a sign-in link" not in answer(base + "/sign-in")[1]
    assert "Email me a sign-in link" in answer(base + "/sign-in", host=ADMIN_HOST)[1]
    assert 'name="password"' not in answer(base + "/sign-in", host=ADMIN_HOST)[1]


@pytest.mark.image
def test_nothing_is_served_without_the_password(site):
    _, base, member = site
    script = re.search(r'src="(/_next/static/[^"]+\.js)"', answer(base + "/")[1]).group(1)
    assert answer(base + script)[0] == 200
    for path in ("/", f"/members/{member}", "/sign-in", "/admin", script, "/favicon.ico"):
        assert answer(base + path, password=None)[0] == 401, f"{path} answered without the password"
        assert answer(base + path, password="not-it")[0] == 401, f"{path} answered with a wrong password"
    assert answer(base + "/admin", password=None, host=ADMIN_HOST)[0] == 401


@pytest.mark.image
def test_the_health_address_answers_without_the_password_and_says_nothing(site):
    _, base, _ = site
    status, body, _ = answer(base + "/up", password=None)
    assert (status, body) == (200, "ok")


@pytest.mark.image
def test_an_open_site_asks_for_no_password(image, store):
    network, database, _ = store
    name, port = f"sbm-site-test-{uuid.uuid4().hex[:8]}", free_port()
    docker("run", "--detach", "--name", name, "--network", network, "--publish", f"127.0.0.1:{port}:{PORT}",
           "--env", f"DATABASE_URL={database}", "--env", "SITE_URL=http://localhost", "--env", f"ADMIN_URL=http://{ADMIN_HOST}",
           "--env", "MAIL_DELIVERY=console", "--env", "SITE_ACCESS=open", image)
    try:
        base = f"http://127.0.0.1:{port}"
        wait_until(lambda: answer(base + "/up", password=None)[0] == 200, "the open site")
        assert answer(base + "/about", password=None)[0] == 200
    finally:
        docker("rm", "--force", name, check=False)


@pytest.mark.image
def test_a_site_behind_cloudflare_sends_whatever_skipped_it_to_its_own_address_and_logs_who(image, store):
    network, database, _ = store
    name, port = f"sbm-site-test-{uuid.uuid4().hex[:8]}", free_port()
    docker("run", "--detach", "--name", name, "--network", network, "--publish", f"127.0.0.1:{port}:{PORT}",
           "--env", f"DATABASE_URL={database}", "--env", "SITE_URL=http://localhost", "--env", f"ADMIN_URL=http://{ADMIN_HOST}",
           "--env", "MAIL_DELIVERY=console", "--env", "SITE_ACCESS=open", "--env", "SITE_FRONT=cloudflare", image)
    try:
        base = f"http://127.0.0.1:{port}"
        wait_until(lambda: answer(base + "/up", password=None)[0] == 200, "the site behind Cloudflare")
        status, _, location = answer(base + "/floor?week=2026-12-07", password=None)
        assert (status, location) == (301, "http://localhost/floor?week=2026-12-07")
        assert answer(base + "/about", password=None, cf_ray="8f2b6c1d3e4a5b6c-IAD")[0] == 200
        logs = docker("logs", name)
        assert "off-cloudflare: 127.0.0.1" in logs.stdout + logs.stderr and "/floor" in logs.stdout + logs.stderr
    finally:
        docker("rm", "--force", name, check=False)


@pytest.mark.image
def test_a_misspelled_front_setting_stops_the_site_instead_of_serving(image):
    run = docker("run", "--rm", "--env", "DATABASE_URL=postgresql://nobody@127.0.0.1:1/none", "--env", "SITE_URL=http://localhost",
                 "--env", f"ADMIN_URL=http://{ADMIN_HOST}", "--env", "MAIL_DELIVERY=console", "--env", "SITE_ACCESS=open",
                 "--env", "SITE_FRONT=cloudflre", image, check=False, timeout=60)
    assert run.returncode != 0
    assert "SITE_FRONT" in run.stdout + run.stderr


@pytest.mark.image
@pytest.mark.parametrize("access", [[], ["--env", "SITE_ACCESS=password"], ["--env", "SITE_ACCESS=opne"]])
def test_without_a_clear_answer_on_access_the_site_stops_instead_of_serving(image, access):
    run = docker("run", "--rm", "--env", "DATABASE_URL=postgresql://nobody@127.0.0.1:1/none", "--env", "SITE_URL=http://localhost",
                 "--env", f"ADMIN_URL=http://{ADMIN_HOST}", "--env", "MAIL_DELIVERY=console", *access, image, check=False, timeout=60)
    assert run.returncode != 0
    assert "SITE_ACCESS" in run.stdout + run.stderr or "SITE_PASSWORD" in run.stdout + run.stderr


@pytest.mark.image
def test_the_site_answers_over_ipv4_and_ipv6(site):
    name, _, _ = site
    for address in ("127.0.0.1", "[::1]"):
        asked = docker("exec", name, "node", "-e",
                       f"fetch('http://{address}:{PORT}/up').then(r => console.log(r.status))", check=False)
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
    run = docker("run", "--rm", "--env", "SITE_URL=http://localhost", "--env", f"ADMIN_URL=http://{ADMIN_HOST}", "--env", "MAIL_DELIVERY=console", "--env", "SITE_ACCESS=open", image,
                 check=False, timeout=60)
    assert run.returncode != 0
    assert "DATABASE_URL" in run.stdout + run.stderr


@pytest.fixture(scope="module")
def roll_calls(store, site):
    """Two made-up roll calls with totals, put in the sample record, which holds none. Returns their addresses. The
    database's container has the network's name."""
    docker("exec", store[0], "psql", "--username", "sbm", "--set", "ON_ERROR_STOP=1", "--command",
           "INSERT INTO public_record.vote_event (id, date, question, result, yea, nay, present, not_voting) VALUES "
           "('made-up-vote-1', '2026-11-20', 'On a made-up question', 'Passed', 218, 212, 1, 4), "
           "('made-up-vote-2', '2026-11-21', 'On another made-up question', 'Rejected', 47, 53, 0, 0)")
    return ["/votes/made-up-vote-1", "/votes/made-up-vote-2"]


@pytest.mark.image
def test_a_roll_call_names_its_own_title_description_and_picture_on_the_sites_public_address(site, roll_calls):
    _, base, _ = site
    page = answer(base + roll_calls[0])[1]
    front = answer(base + "/")[1]
    assert head_tag(page, "og:title") != head_tag(front, "og:title")
    assert re.search(r"Yea \d+, Nay \d+", head_tag(page, "og:description"))
    assert head_tag(page, "description") == head_tag(page, "og:description")
    assert head_tag(page, "og:image").startswith(f"http://localhost{roll_calls[0]}/opengraph-image")
    assert (head_tag(page, "og:image:width"), head_tag(page, "og:image:height")) == ("1200", "630")
    assert head_tag(page, "twitter:card") == "summary_large_image"


@pytest.mark.image
def test_a_roll_calls_picture_is_a_png_the_shape_link_cards_use(site, roll_calls):
    _, base, _ = site
    status, kind, data = picture(f"{base}{roll_calls[0]}/opengraph-image")
    assert (status, kind) == (200, "image/png")
    assert png_size(data) == (1200, 630)


@pytest.mark.image
def test_behind_the_password_a_decided_roll_calls_picture_is_kept_only_by_the_browser_that_gave_it(site, roll_calls):
    _, base, _ = site
    address = urllib.parse.urlsplit(base)
    asked = http.client.HTTPConnection(address.netloc, timeout=30)
    asked.request("GET", f"{roll_calls[0]}/opengraph-image", headers={"Authorization": "Basic " + base64.b64encode(f"anyone:{GATE}".encode()).decode()})
    kept = asked.getresponse().getheader("Cache-Control")
    asked.close()
    assert kept == "private, max-age=86400"


@pytest.mark.image
def test_two_roll_calls_have_two_different_pictures(site, roll_calls):
    _, base, _ = site
    one, other = (picture(f"{base}{path}/opengraph-image")[2] for path in roll_calls)
    assert one != other


@pytest.mark.image
def test_a_roll_call_that_does_not_exist_has_no_picture(site):
    _, base, _ = site
    assert picture(f"{base}/votes/no-such-roll-call/opengraph-image")[0] == 404


@pytest.mark.image
def test_the_front_page_says_what_the_site_is_and_has_a_picture(site):
    _, base, _ = site
    page = answer(base + "/")[1]
    assert head_tag(page, "og:title") == "Shining Beacon Media"
    assert head_tag(page, "description") == "Federal, state and local government, covered from the record."
    address = head_tag(page, "og:image")
    assert address.startswith("http://localhost/opengraph-image")
    status, kind, data = picture(base + address.removeprefix("http://localhost"))
    assert (status, kind) == (200, "image/png")
    assert png_size(data) == (1200, 630)


@pytest.mark.image
def test_a_page_with_no_picture_of_its_own_shows_the_sites(site):
    _, base, member = site
    assert head_tag(answer(f"{base}/members/{member}")[1], "og:image").startswith("http://localhost/opengraph-image")


@pytest.mark.image
def test_the_site_has_an_icon_for_the_browser_tab_and_the_phone_home_screen(site):
    _, base, _ = site
    page = answer(base + "/")[1]
    for rel in ("icon", "apple-touch-icon"):
        link = re.search(rf'<link rel="{rel}" href="([^"]+)"', page)
        assert link, f"the page links no {rel}"
        status, kind, data = picture(base + html.unescape(link.group(1)))
        assert (status, kind) == (200, "image/png")
        png_size(data)


@pytest.mark.image
def test_no_picture_is_served_without_the_password(site, roll_calls):
    _, base, _ = site
    for path in ("/opengraph-image", f"{roll_calls[0]}/opengraph-image", "/icon", "/apple-icon"):
        assert picture(base + path, password=None)[0] == 401, f"{path} answered without the password"
