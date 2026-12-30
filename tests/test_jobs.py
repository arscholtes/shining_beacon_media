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
ENTRY = re.compile(r"^(\S+ \S+ \S+ \S+ \S+) python3 scripts/run_job\.py (\S+)( --again)?$")


def scheduled():
    """Returns {job: its five cron fields} from the schedule file."""
    lines = [line for line in SCHEDULE.read_text().splitlines() if line.strip() and not line.startswith("#") and "=" not in line.split()[0]]
    found = {}
    for line in lines:
        entry = ENTRY.match(line)
        assert entry, f"the schedule holds a line that is not a job: {line}"
        if not entry.group(3):
            found[entry.group(2)] = entry.group(1)
    return found


def retried():
    """Returns {job: its five cron fields} for the schedule file's second tries."""
    return {e.group(2): e.group(1) for e in map(ENTRY.match, SCHEDULE.read_text().splitlines()) if e and e.group(3)}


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


def test_the_schedule_holds_the_six_data_jobs_at_the_times_herald_runs_them_but_the_backfill_once_a_night_with_ucdp_weekly_and_government_notices_every_15_minutes():
    assert scheduled() == {**HERALD, "history": "10 1 * * *", "ucdp": "0 7 * * 1", "official": "*/15 * * * *"}


def test_the_schedule_says_its_times_are_eastern():
    assert "CRON_TZ=America/New_York" in SCHEDULE.read_text().splitlines()


def test_every_scheduled_job_is_one_the_runner_knows_and_runs_the_command_the_readme_lists():
    from sbm_data import jobs

    assert set(jobs.JOBS) == set(HERALD) | {"official", "ucdp"}
    assert {name: job.command for name, job in jobs.JOBS.items()} == {
        "floor": ("scripts/collect.py", "floor"),
        "votes-sitting": ("scripts/collect.py", "votes", "--only-if-in-session"),
        "votes": ("scripts/collect.py", "votes"),
        "history": ("scripts/collect.py", "history", "--minutes", "50"),
        "daily": ("scripts/daily.sh",),
        "portraits": ("scripts/collect.py", "portraits"),
        "official": ("scripts/collect.py", "official"),
        "ucdp": ("scripts/collect.py", "ucdp"),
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


def checked(monkeypatch, name, check):
    """Gives the job `name` the check `check` for this test, and returns what the check was handed on each call."""
    from sbm_data import jobs

    calls = []

    def recording(con, started, root):
        calls.append((started, root))
        return check(con, started, root)

    monkeypatch.setitem(jobs.JOBS, name, jobs.JOBS[name]._replace(check=recording))
    return calls


def test_a_run_whose_check_finds_its_work_not_done_is_recorded_as_failed_with_the_reason(con, database_url, tmp_path, monkeypatch):
    from sbm_data import jobs

    checked(monkeypatch, "floor", lambda con, started, root: "the floor named roll call 384 and it is not stored")
    assert jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")')) == jobs.UNDONE
    assert runs(con) == [("floor", "failed", True, "ran, but the floor named roll call 384 and it is not stored")]


def test_a_run_whose_check_passes_is_recorded_as_succeeded_and_the_check_is_given_the_runs_start_and_the_repo(con, database_url, tmp_path, monkeypatch):
    from sbm_data import jobs

    calls = checked(monkeypatch, "floor", lambda con, started, root: None)
    root = repo(tmp_path, 'print("loaded")')
    assert jobs.run(database_url, "floor", root) == 0
    assert runs(con) == [("floor", "succeeded", True, None)]
    [(started, given)] = calls
    assert started == con.execute("SELECT started_at FROM job_run").fetchone()[0]
    assert given == root


def test_a_job_that_fails_is_not_checked(con, database_url, tmp_path, monkeypatch):
    from sbm_data import jobs

    calls = checked(monkeypatch, "floor", lambda con, started, root: None)
    assert jobs.run(database_url, "floor", repo(tmp_path, "import sys\nsys.exit(3)")) == 3
    assert calls == []


def test_a_check_that_cannot_run_is_recorded_as_a_failure_and_raised(con, database_url, tmp_path, monkeypatch):
    from sbm_data import jobs

    def broken(con, started, root):
        raise LookupError("no table named floor_day")

    checked(monkeypatch, "floor", broken)
    with pytest.raises(LookupError):
        jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")'))
    [(job, result, finished, error)] = runs(con)
    assert (job, result, finished) == ("floor", "failed", True)
    assert error == "its check could not run: LookupError('no table named floor_day')"


def test_both_vote_jobs_check_that_they_loaded_every_vote_the_chambers_have_held():
    from sbm_data import checks, jobs

    for name in ("votes", "votes-sitting"):
        assert jobs.JOBS[name].check.func is checks.votes


def test_the_floor_and_official_jobs_check_their_work():
    from sbm_data import checks, jobs

    assert jobs.JOBS["floor"].check is checks.floor
    assert jobs.JOBS["official"].check is checks.official


def watched(monkeypatch, web, prefix=None):
    """Points the runner at the local server as its healthchecks.io address, under a made-up ping key. Returns that key."""
    monkeypatch.setenv("SBM_HEALTHCHECKS_URL", f"{web[1]}/made-up-ping-key")
    if prefix:
        monkeypatch.setenv("SBM_HEALTHCHECKS_PREFIX", prefix)
    return "made-up-ping-key"


def test_a_run_tells_healthchecks_it_started_and_that_it_succeeded_under_the_jobs_name(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    assert jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")')) == 0
    assert posted == [("/made-up-ping-key/floor/start?create=1", ""), ("/made-up-ping-key/floor/0?create=1", "")]


def test_a_failed_run_tells_healthchecks_its_exit_status_and_the_end_of_what_it_printed(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    jobs.run(database_url, "floor", repo(tmp_path, 'import sys\nprint("the source refused every request")\nsys.exit(3)'))
    (path, body) = posted[-1]
    assert path == "/made-up-ping-key/floor/3?create=1"
    assert "the source refused every request" in body


def test_a_run_whose_check_finds_its_work_not_done_tells_healthchecks_it_failed_and_why(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    checked(monkeypatch, "floor", lambda con, started, root: "the floor named roll call 384 and it is not stored")
    jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")'))
    assert posted[-1] == (f"/made-up-ping-key/floor/{jobs.UNDONE}?create=1", "ran, but the floor named roll call 384 and it is not stored")


def test_a_morning_job_that_cannot_start_tells_healthchecks_it_failed(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    root = repo(tmp_path, "")
    with held(root, "daily"):
        jobs.run(database_url, "daily", root)
    [(path, body)] = posted
    assert path == f"/made-up-ping-key/daily/{jobs.BUSY}?create=1"
    assert "still running" in body


def test_a_run_that_leaves_the_work_to_the_one_still_going_tells_healthchecks_nothing(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    root = repo(tmp_path, "")
    with held(root, "floor"):
        jobs.run(database_url, "floor", root)
    assert posted == []


def test_the_name_on_healthchecks_carries_the_machines_prefix(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web, prefix="mac-")
    jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")'))
    assert [path for path, body in posted] == ["/made-up-ping-key/mac-floor/start?create=1", "/made-up-ping-key/mac-floor/0?create=1"]


def test_a_job_runs_and_is_recorded_as_usual_when_healthchecks_does_not_answer_and_the_key_is_never_printed(con, database_url, tmp_path, monkeypatch, capsys):
    import socket

    from sbm_data import jobs

    with socket.socket() as unused:
        unused.bind(("127.0.0.1", 0))
        port = unused.getsockname()[1]
    monkeypatch.setenv("SBM_HEALTHCHECKS_URL", f"http://127.0.0.1:{port}/made-up-ping-key")
    assert jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")')) == 0
    assert runs(con) == [("floor", "succeeded", True, None)]
    printed = capsys.readouterr().out
    assert "healthchecks.io did not take" in printed
    assert "made-up-ping-key" not in printed


def test_a_run_sends_no_ping_when_no_healthchecks_address_is_set(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    monkeypatch.delenv("SBM_HEALTHCHECKS_URL", raising=False)
    assert jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")')) == 0
    assert posted == []


def test_the_morning_nightly_and_weekly_jobs_get_one_second_try_and_the_others_none():
    from sbm_data import jobs

    assert {name for name, job in jobs.JOBS.items() if job.retry} == {"history", "daily", "portraits", "ucdp"}


def test_the_schedule_tries_each_of_them_again_30_minutes_later_and_history_once_its_50_minutes_are_up():
    assert retried() == {"history": "10 2 * * *", "daily": "30 5 * * *", "portraits": "30 6 * * 0", "ucdp": "30 7 * * 1"}


def test_a_first_try_that_fails_tells_healthchecks_only_that_it_started_and_says_when_it_is_tried_again(con, database_url, tmp_path, monkeypatch, web, posted, capsys):
    from sbm_data import jobs

    watched(monkeypatch, web)
    assert jobs.run(database_url, "history", repo(tmp_path, 'import sys\nprint("voteview timed out")\nsys.exit(1)')) == 1
    assert posted == [("/made-up-ping-key/history/start?create=1", "")]
    assert runs(con) == [("history", "failed", True, "exit 1\nvoteview timed out\n")]
    assert "it is tried once more" in capsys.readouterr().out


def test_a_second_try_runs_after_a_failed_first_and_reports_both_when_it_fails_too(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    root = repo(tmp_path, 'import sys\nprint("voteview timed out")\nsys.exit(1)')
    jobs.run(database_url, "history", root)
    assert jobs.run(database_url, "history", root, again=True) == 1
    (path, body) = posted[-1]
    assert path == "/made-up-ping-key/history/1?create=1"
    assert body.startswith("second try. The first, at ") and body.count("voteview timed out") == 2
    assert [r[1] for r in runs(con)] == ["failed", "failed"]


def test_a_second_try_that_succeeds_tells_healthchecks_the_job_is_done(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    root = repo(tmp_path, 'import sys\nprint("voteview timed out")\nsys.exit(1)')
    jobs.run(database_url, "history", root)
    (root / "scripts" / "collect.py").write_text('print("loaded")')
    assert jobs.run(database_url, "history", root, again=True) == 0
    assert posted[-2:] == [("/made-up-ping-key/history/start?create=1", ""), ("/made-up-ping-key/history/0?create=1", "")]


def test_a_second_try_does_nothing_when_the_last_run_succeeded(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    root = repo(tmp_path, 'print("loaded")')
    jobs.run(database_url, "history", root)
    assert jobs.run(database_url, "history", root, again=True) == 0
    assert len(runs(con)) == 1 and len(posted) == 2


def test_a_second_try_does_nothing_while_the_first_is_still_going(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    con.execute("INSERT INTO job_run (job) VALUES ('history')")
    con.commit()
    assert jobs.run(database_url, "history", repo(tmp_path, 'print("loaded")'), again=True) == 0
    assert len(runs(con)) == 1 and posted == []


def test_a_job_runs_and_is_recorded_as_usual_when_healthchecks_takes_the_start_ping_and_closes_without_answering(con, database_url, tmp_path, monkeypatch, web, refuse, capsys):
    from sbm_data import jobs

    key = watched(monkeypatch, web)
    refuse[f"/{key}/floor/start?create=1"] = None
    assert jobs.run(database_url, "floor", repo(tmp_path, 'print("loaded")')) == 0
    assert runs(con) == [("floor", "succeeded", True, None)]
    printed = capsys.readouterr().out
    assert "healthchecks.io did not take the start ping for floor" in printed
    assert key not in printed


def test_a_run_ends_with_its_jobs_own_status_when_healthchecks_closes_the_end_ping_without_answering(con, database_url, tmp_path, monkeypatch, web, refuse, capsys):
    from sbm_data import jobs

    key = watched(monkeypatch, web)
    refuse[f"/{key}/floor/3?create=1"] = None
    assert jobs.run(database_url, "floor", repo(tmp_path, "import sys\nsys.exit(3)")) == 3
    assert runs(con)[0][:3] == ("floor", "failed", True)
    assert key not in capsys.readouterr().out


def test_a_run_killed_by_a_signal_tells_healthchecks_it_failed_with_the_end_of_what_it_printed(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    jobs.run(database_url, "floor", repo(tmp_path, 'import os, signal\nprint("loading the floor", flush=True)\nos.kill(os.getpid(), signal.SIGKILL)'))
    (path, body) = posted[-1]
    assert path == "/made-up-ping-key/floor/fail?create=1"
    assert "loading the floor" in body


def test_a_second_try_killed_by_a_signal_tells_healthchecks_it_failed_and_reports_both_tries(con, database_url, tmp_path, monkeypatch, web, posted):
    from sbm_data import jobs

    watched(monkeypatch, web)
    root = repo(tmp_path, 'import sys\nprint("voteview timed out")\nsys.exit(1)')
    jobs.run(database_url, "history", root)
    (root / "scripts" / "collect.py").write_text('import os, signal\nprint("loading the backfill", flush=True)\nos.kill(os.getpid(), signal.SIGKILL)')
    jobs.run(database_url, "history", root, again=True)
    (path, body) = posted[-1]
    assert path == "/made-up-ping-key/history/fail?create=1"
    assert "voteview timed out" in body and "loading the backfill" in body
