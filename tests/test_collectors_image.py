"""The image that runs the collectors on their schedule: the code copied in, the scheduler as its command, no test packages.

The tests marked `image` build and run it, so they need Docker and run from the Mac: `pytest -m image`."""
import json
import tomllib
import uuid

import pytest
import yaml

from conftest import ROOT
from test_production_image import docker

DOCKERFILE = ROOT / "Dockerfile.production"
FLY = ROOT / "fly.toml"
DATA = "/app/data"


def jobs_service():
    """Returns compose.yaml's service for the collectors' production image."""
    return yaml.safe_load((ROOT / "compose.yaml").read_text())["services"]["jobs"]


def fly():
    """Returns Fly's settings for the collectors."""
    return tomllib.loads(FLY.read_text())


def test_the_collectors_image_runs_from_compose_only_when_asked_for():
    assert jobs_service()["profiles"] == ["production"]
    assert jobs_service()["build"] == {"context": ".", "dockerfile": "Dockerfile.production"}


def test_the_collectors_service_mounts_its_data_folder_and_none_of_the_repo():
    [volume] = jobs_service()["volumes"]
    assert volume.endswith(f":{DATA}") and not volume.startswith(".")


def test_the_image_does_not_wait_for_someone_to_run_a_command():
    assert "sleep" not in DOCKERFILE.read_text()


def test_fly_runs_the_collectors_in_the_app_and_region_that_exist():
    assert fly()["app"] == "shining-beacon-collectors"
    assert fly()["primary_region"] == "iad"
    assert fly()["build"]["dockerfile"] == "Dockerfile.production"


def test_fly_keeps_the_data_folder_on_a_volume_and_opens_nothing_to_the_internet():
    assert fly()["mounts"]["destination"] == DATA
    assert "http_service" not in fly() and "services" not in fly()


def test_fly_holds_no_database_address_for_the_collectors():
    assert "SBM_DATABASE_URL" not in fly().get("env", {})


@pytest.fixture(scope="module")
def image():
    """The collectors' production image, built from this checkout. Returns its tag."""
    tag = f"sbm-jobs-test:{uuid.uuid4().hex[:8]}"
    docker("build", "--file", str(DOCKERFILE), "--tag", tag, str(ROOT))
    yield tag
    docker("rmi", "--force", tag, check=False)


@pytest.mark.image
def test_the_image_opens_the_store_and_then_starts_the_scheduler_on_the_schedule_file(image):
    command = json.loads(docker("inspect", "--format", "{{json .Config.Cmd}}", image).stdout)
    assert command[:2] == ["sh", "-c"]
    assert command[2] == "python3 scripts/check_store.py && exec supercronic /app/crontab"


@pytest.mark.image
def test_a_container_that_cannot_open_the_store_stops_before_the_scheduler_starts(image):
    run = docker("run", "--rm", "--env", "SBM_DATABASE_URL=postgresql://nobody@127.0.0.1:1/none", image, check=False, timeout=60)
    assert run.returncode != 0
    assert "SBM_DATABASE_URL" in run.stderr and "read crontab" not in run.stdout + run.stderr



@pytest.mark.image
def test_the_scheduler_accepts_the_schedule_file(image):
    docker("run", "--rm", image, "supercronic", "-test", "/app/crontab")


@pytest.mark.image
def test_the_image_holds_the_collectors_packages_and_not_the_test_ones(image):
    docker("run", "--rm", image, "python3", "-c", "import psycopg, yaml")
    assert docker("run", "--rm", image, "python3", "-c", "import pytest", check=False).returncode != 0


@pytest.mark.image
def test_the_image_keeps_eastern_time_as_the_collectors_expect(image):
    zone = docker("run", "--rm", image, "python3", "-c", "import time; print(time.tzname[0])").stdout.strip()
    assert zone == "EST"


@pytest.mark.image
def test_the_image_can_pull_the_open_datasets_the_morning_job_reads(image):
    docker("run", "--rm", image, "git", "--version")
    docker("run", "--rm", image, "curl", "--version")


@pytest.mark.image
def test_the_runner_in_the_image_refuses_a_job_it_does_not_know(image):
    run = docker("run", "--rm", "--env", "SBM_DATABASE_URL=postgresql://nobody@127.0.0.1:1/none", image,
                 "python3", "scripts/run_job.py", "senate-check", check=False)
    assert run.returncode != 0 and "senate-check" in run.stdout + run.stderr


@pytest.mark.image
def test_the_image_holds_the_writer_files_the_article_job_reads_and_nothing_else_of_the_claude_folder(image):
    assert docker("run", "--rm", image, "ls", "/app/.claude").stdout.split() == ["agents"]
    docker("run", "--rm", image, "test", "-f", "/app/.claude/agents/writer-addams.md")
