"""The development environment: one compose file for the whole system, and run buttons that point at things that exist."""
import re
import xml.etree.ElementTree as ET

import yaml

from conftest import ROOT

COMPOSE = ROOT / "compose.yaml"
RUN = ROOT / ".run"
IMAGE_FILES = (ROOT / "Dockerfile", ROOT / "web" / "Dockerfile", ROOT / "web" / "Dockerfile.production", ROOT / "web" / "fly.toml",
               ROOT / "Dockerfile.production", ROOT / "fly.toml")
REPO_PATH = re.compile(r"(?:web/)?(?:scripts|tests)/[\w./-]+")
COMPOSE_SERVICE = re.compile(r"docker compose (?:run|exec)(?: --?[\w-]+)* (\w+)")
SECRET_WORD = re.compile(r"(?i)(api[_-]?key|token|secret|password)\s*[:=]\s*[^\s$]")


def services():
    """Returns the services compose.yaml defines, by name."""
    return yaml.safe_load(COMPOSE.read_text())["services"]


def buttons():
    """Returns (file name, every command string in it) for each run button."""
    found = []
    for path in sorted(RUN.glob("*.run.xml")):
        options = ET.parse(path).getroot().iter("option")
        found.append((path.name, " ".join(o.get("value", "") for o in options)))
    return found


def test_compose_starts_the_database_the_collectors_and_the_website():
    started = {name for name, service in services().items() if "profiles" not in service}
    assert started == {"db", "collector", "web"}


def test_the_database_and_the_website_are_published_to_this_machine_only_on_their_project_ports():
    assert services()["db"]["ports"] == ["127.0.0.1:5433:5432"]
    assert "127.0.0.1:3210:3210" in services()["web"]["ports"]


def test_there_is_a_button_that_starts_everything():
    commands = dict(buttons())
    assert "docker compose up" in commands["Start everything.run.xml"]


def test_every_run_button_names_scripts_and_services_that_exist():
    assert buttons(), "no run buttons in .run/"
    for name, command in buttons():
        for path in REPO_PATH.findall(command):
            assert (ROOT / path).exists(), f"{name} names {path}, which does not exist"
        for service in COMPOSE_SERVICE.findall(command):
            assert service in services(), f"{name} runs in {service}, which compose.yaml does not define"


def test_no_setup_file_holds_a_key_or_a_password():
    files = [COMPOSE, *IMAGE_FILES, *sorted(RUN.glob("*.run.xml"))]
    for path in files:
        found = SECRET_WORD.search(path.read_text())
        assert not found, f"{path.name} holds what looks like a secret: {found.group(0)}"
