"""GitHub runs every suite on every pull request, on the versions the live site runs on, and is given no secrets."""
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / ".github/workflows/tests.yml"


def workflow():
    return yaml.load(WORKFLOW.read_text(), Loader=yaml.BaseLoader)


def commands():
    """Every shell line the workflow runs, job by job."""
    return {name: "\n".join(step.get("run", "") for step in job["steps"]) for name, job in workflow()["jobs"].items()}


def version(dockerfile, image):
    """The version of an image a Dockerfile starts from, as in FROM python:3.15-slim."""
    return re.search(rf"FROM {image}:([\d.]+)", (ROOT / dockerfile).read_text())[1]


def given(job, setting):
    """What a job hands an action for one setting, such as python-version."""
    return next(step["with"][setting] for step in workflow()["jobs"][job]["steps"] if setting in step.get("with", {}))


def test_it_runs_on_every_pull_request_and_on_main():
    on = workflow()["on"]
    assert "pull_request" in on and on["push"]["branches"] == ["main"]


def test_it_runs_every_suite_the_docs_name():
    ran = "\n".join(commands().values())
    for suite in ("pytest", "npm test", "npm run db:test", "npm run test:db", "next typegen", "npm run typecheck", "npm run build"):
        assert suite in ran, suite


def test_it_uses_the_versions_the_live_site_runs_on():
    assert given("python", "python-version") == version("Dockerfile.production", "python")
    assert given("web", "node-version") == version("web/Dockerfile.production", "node")
    postgres = re.search(r"image: (postgres:\d+)", next(p for p in (ROOT / "docker-compose.yml", ROOT / "compose.yaml") if p.exists()).read_text())[1]
    for job in workflow()["jobs"].values():
        assert job["services"]["postgres"]["image"] == postgres


def test_it_can_only_read_the_repo_and_is_given_no_secrets():
    assert workflow()["permissions"] == {"contents": "read"}
    assert "secrets." not in WORKFLOW.read_text() and "pull_request_target" not in WORKFLOW.read_text()


def test_a_stuck_run_ends_by_itself():
    assert all(int(job["timeout-minutes"]) <= 30 for job in workflow()["jobs"].values())
