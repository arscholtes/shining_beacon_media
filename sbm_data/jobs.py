"""The scheduled jobs: what each one runs, the lock that keeps two runs apart, and the record a run leaves in job_run."""
import fcntl
import os
import subprocess
import sys
import urllib.error
import urllib.request
from collections import deque, namedtuple
from functools import partial
from pathlib import Path
from zoneinfo import ZoneInfo

from . import checks, db
from .fetch import NO_ANSWER

BUSY = 75  # the status a run ends with when it may not start; lockf gives herald's wrappers the same one
TAIL = 20  # lines of a failed run's output kept in job_run.error
EASTERN = ZoneInfo("America/New_York")  # the crontab file's time zone, for the times a second try reports
PING_SECONDS = 10  # the longest a run waits for healthchecks.io before carrying on without it
UNDONE = 1  # the status a run ends with when its job exited cleanly but its check found the work not done
Job = namedtuple("Job", "command lock busy_fails check retry", defaults=(False, None, False))
JOBS = {
    "floor": Job(("scripts/collect.py", "floor"), "floor", check=checks.floor),
    # The two vote jobs share a lock, so they never load the same votes at once.
    # The sitting job runs every 5 minutes, so it may expect a vote sooner; it asks the Senate only while a chamber sits.
    "votes-sitting": Job(("scripts/collect.py", "votes", "--only-if-in-session"), "votes", check=partial(checks.votes, lag="45 minutes", asks_senate=False)),
    "votes": Job(("scripts/collect.py", "votes"), "votes", check=partial(checks.votes, lag="90 minutes", asks_senate=True)),
    # The jobs that run once a night, a morning or a week get a second try (crontab), so one blip costs a run, not a day.
    "history": Job(("scripts/collect.py", "history", "--minutes", "50"), "history", retry=True),
    # A morning job still going a day later is something to look at, so the next one fails instead of skipping.
    "daily": Job(("scripts/daily.sh",), "daily", busy_fails=True, retry=True),
    "portraits": Job(("scripts/collect.py", "portraits"), "portraits", retry=True),
    "official": Job(("scripts/collect.py", "official"), "official", check=checks.official),
    "ucdp": Job(("scripts/collect.py", "ucdp"), "ucdp", retry=True),
}


def _record(url, sql, params):
    """Writes one statement to job_run on its own short connection and returns the row it gives back."""
    con = db.connect(url)
    row = con.execute(sql, params).fetchone()
    con.commit()
    con.close()
    return row


def run(url, name, root, again=False):
    """Runs one job in the repo folder `root` unless its lock is held, records the run in job_run, and returns its exit status.

    again: run as the job's second try, only when its newest run failed; a failed second try reports both tries."""
    if name not in JOBS:
        raise ValueError(f"no job named {name}; the jobs are {', '.join(JOBS)}")
    job = JOBS[name]
    root = Path(root)
    first = _record(url, "SELECT started_at, result, error FROM job_run WHERE job = %s ORDER BY id DESC LIMIT 1", (name,)) if again else None
    if again and (first is None or first[1] != "failed"):
        print(f"{name}: no second try, its last run did not fail")
        return 0
    with open(root / "data" / f"{job.lock}.lock", "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            if not job.busy_fails:
                print(f"{name}: skipped, the last run is still going")
                return 0
            error = f"{name} did not start: the last run is still running (lock {lock.name})"
            _record(url, "INSERT INTO job_run (job, finished_at, result, error) VALUES (%s, now(), 'failed', %s) RETURNING id", (name, error))
            print(error)
            _ping(name, str(BUSY), error)
            return BUSY
        run_id, started = _record(url, "INSERT INTO job_run (job) VALUES (%s) RETURNING id, started_at", (name,))
        _ping(name, "start")
        program = [sys.executable] if job.command[0].endswith(".py") else ["bash"]
        env = {**os.environ, "SBM_DATABASE_URL": url, "SBM_PYTHON": sys.executable}
        process = subprocess.Popen([*program, *job.command], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        tail = deque(maxlen=TAIL)
        for line in process.stdout:
            sys.stdout.write(line)
            tail.append(line)
        status = process.wait()
        result, error = ("succeeded", None) if status == 0 else ("failed", f"exit {status}\n{''.join(tail)}")
        if status == 0 and job.check:
            try:
                undone = _checked(url, job.check, started, root)
            except Exception as problem:  # recorded, so the run does not look killed, then raised as it came
                _record(url, "UPDATE job_run SET finished_at = now(), result = 'failed', error = %s WHERE id = %s RETURNING id",
                        (f"its check could not run: {problem!r}", run_id))
                raise
            if undone:
                result, error, status = "failed", f"ran, but {undone}", UNDONE
                print(error)
        _record(url, "UPDATE job_run SET finished_at = now(), result = %s, error = %s WHERE id = %s RETURNING id", (result, error, run_id))
        # A run the system killed has a negative status, and healthchecks.io takes exit statuses from 0 to 255 only.
        signal = "fail" if status < 0 else str(status)
        if status and job.retry and not again:
            print(f"{name} failed; it is tried once more at its second time in the crontab file")
        elif status and again:
            _ping(name, signal, f"second try. The first, at {first[0].astimezone(EASTERN):%-I:%M %p}, failed: {first[2]}\nThis one: {error}")
        else:
            _ping(name, signal, error or "")
        return status


def _ping(name, signal, body=""):
    """Tells healthchecks.io a job's `signal` ("start", "fail", or its exit status) under its name, when SBM_HEALTHCHECKS_URL is set.

    The address holds the project's ping key, so it is never printed. healthchecks.io knows each job's schedule and sends the
    alert, so a ping it does not take only costs that one message: the run carries on and says so in its own output."""
    if "SBM_HEALTHCHECKS_URL" not in os.environ:
        return
    slug = os.environ.get("SBM_HEALTHCHECKS_PREFIX", "") + name
    request = urllib.request.Request(f"{os.environ['SBM_HEALTHCHECKS_URL']}/{slug}/{signal}?create=1", data=body.encode(), method="POST")
    try:
        urllib.request.urlopen(request, timeout=PING_SECONDS).close()
    except urllib.error.HTTPError as error:
        print(f"healthchecks.io did not take the {signal} ping for {slug}: it answered {error.code}")
    except (urllib.error.URLError, *NO_ANSWER) as error:
        print(f"healthchecks.io did not take the {signal} ping for {slug}: {getattr(error, 'reason', error)}")


def _checked(url, check, started, root):
    """Runs a job's check on its own connection and returns what it found not done, or None."""
    con = db.connect(url)
    try:
        return check(con, started, root)
    finally:
        con.close()
