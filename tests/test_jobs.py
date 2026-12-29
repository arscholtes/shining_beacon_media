"""The scheduled jobs: the schedule file, the one runner every job goes through, and the record each run leaves."""
import fcntl
import re

import psycopg
import pytest

from conftest import ROOT

SCHEDULE = ROOT / "crontab"
HERALD = {
    "floor": "*/5 * * * *",
    "votes-sitting": "2-59/5 * * * *",
    "votes": "31 * * * *",
    "history": "10 * * * *",
    "daily": "0 5 * * *",
    "portraits": "0 6 * * 0",
}
ENTRY = re.compile(r"^(\S+ \S+ \S+ \S+ \S+) python3 scripts/run_job\.py (\S+)$")


def scheduled():
    """Returns {job: its five cron fields} from the schedule file."""
    lines = [line for line in SCHEDULE.read_text().splitlines() if line.strip() and not line.startswith("#") and "=" not in line.split()[0]]
    found = {}
    for line in lines:
        entry = ENTRY.match(line)
        assert entry, f"the schedule holds a line that is not a job: {line}"
        found[entry.group(2)] = entry.group(1)
    return found


def repo(tmp_path, collector):
    """Returns a stand-in repo folder whose collect.py and daily.sh are the given Python and a one-line script."""
    (tmp_path / "scripts").mkdir()
    (tmp_path / "data").mkdir()
    (tmp_path / "scripts" / "collect.py").write_text(collector)
    (tmp_path / "scripts" / "daily.sh").write_text("touch data/daily-ran\n")
    return tmp_path


def held(root, lock):
    """Takes a job's lock as another run would. Returns the open file; the lock lasts until it is closed."""
    handle = open(root / "data" / f"{lock}.lock", "w")
    fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    return handle


def runs(con):
    """Returns every run recorded, oldest first, as (job, result, whether it finished, error)."""
    return con.execute("SELECT job, result, finished_at IS NOT NULL, error FROM job_run ORDER BY id").fetchall()


def test_the_schedule_holds_the_six_data_jobs_at_the_times_herald_runs_them_but_the_backfill_once_a_night_with_ucdp_weekly_government_notices_every_15_minutes_and_the_days_strip_at_6():
    assert scheduled() == {**HERALD, "history": "10 1 * * *", "ucdp": "0 7 * * 1", "official": "*/15 * * * *", "strip": "0 6 * * *"}


def test_the_schedule_says_its_times_are_eastern():
    assert "CRON_TZ=America/New_York" in SCHEDULE.read_text().splitlines()


def test_every_scheduled_job_is_one_the_runner_knows_and_runs_the_command_the_readme_lists():
    from sbm_data import jobs

    assert set(jobs.JOBS) == set(HERALD) | {"official", "ucdp", "strip"}
    assert {name: job.command for name, job in jobs.JOBS.items()} == {
        "floor": ("scripts/collect.py", "floor"),
        "votes-sitting": ("scripts/collect.py", "votes", "--only-if-in-session"),
        "votes": ("scripts/collect.py", "votes"),
        "history": ("scripts/collect.py", "history", "--minutes", "50"),
        "daily": ("scripts/daily.sh",),
        "portraits": ("scripts/collect.py", "portraits"),
        "official": ("scripts/collect.py", "official"),
        "ucdp": ("scripts/collect.py", "ucdp"),
        "strip": ("scripts/backstage.py", "morning"),
    }


def test_a_run_that_succeeds_is_recorded_as_succeeded(con, database_url, tmp_path):
    from sbm_data import jobs

    assert jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")')) == 0
    assert runs(con) == [("floor", "succeeded", True, None)]


def test_a_run_that_fails_is_recorded_with_the_end_of_what_it_printed_and_exits_with_its_status(con, database_url, tmp_path):
    from sbm_data import jobs

    collector = 'import sys\nprint("the source refused every request")\nsys.exit(3)'
    assert jobs.run(database_url, "floor", repo(tmp_path, collector)) == 3
    [(job, result, finished, error)] = runs(con)
    assert (job, result, finished) == ("floor", "failed", True)
    assert "the source refused every request" in error


def test_a_job_runs_in_the_repo_folder_with_the_database_it_was_given(con, database_url, tmp_path):
    from sbm_data import jobs

    collector = 'import os, pathlib\npathlib.Path("data/seen").write_text(os.environ["SBM_DATABASE_URL"])'
    root = repo(tmp_path, collector)
    jobs.run(database_url, "floor", root)
    assert (root / "data" / "seen").read_text() == database_url


def test_a_run_that_finds_the_last_one_still_going_leaves_the_work_to_it(con, database_url, tmp_path):
    from sbm_data import jobs

    root = repo(tmp_path, 'import pathlib\npathlib.Path("data/ran").touch()')
    with held(root, "floor"):
        assert jobs.run(database_url, "floor", root) == 0
    assert not (root / "data" / "ran").exists()
    assert runs(con) == []


def test_the_two_vote_jobs_never_run_at_once(con, database_url, tmp_path):
    from sbm_data import jobs

    root = repo(tmp_path, 'import pathlib\npathlib.Path("data/ran").touch()')
    with held(root, "votes"):
        assert jobs.run(database_url, "votes-sitting", root) == 0
    assert not (root / "data" / "ran").exists()


def test_a_morning_job_that_finds_yesterdays_still_running_fails_and_says_so(con, database_url, tmp_path):
    from sbm_data import jobs

    root = repo(tmp_path, "")
    with held(root, "daily"):
        assert jobs.run(database_url, "daily", root) == jobs.BUSY
    assert not (root / "data" / "daily-ran").exists()
    [(job, result, finished, error)] = runs(con)
    assert (job, result, finished) == ("daily", "failed", True)
    assert "still running" in error


def test_a_job_the_runner_does_not_know_is_refused_by_name(database_url, tmp_path):
    from sbm_data import jobs

    with pytest.raises(ValueError, match="senate-check"):
        jobs.run(database_url, "senate-check", repo(tmp_path, ""))


def test_a_run_is_recorded_as_succeeded_or_failed_and_nothing_else(con):
    with pytest.raises(psycopg.errors.CheckViolation):
        con.execute("INSERT INTO job_run (job, result) VALUES ('floor', 'skipped')")
