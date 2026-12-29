"""The scheduled jobs: what each one runs, the lock that keeps two runs apart, and the record a run leaves in job_run."""
import fcntl
import os
import subprocess
import sys
from collections import deque, namedtuple
from pathlib import Path

from . import db

BUSY = 75  # the status a run ends with when it may not start; lockf gives herald's wrappers the same one
TAIL = 20  # lines of a failed run's output kept in job_run.error
Job = namedtuple("Job", "command lock busy_fails", defaults=(False,))
JOBS = {
    "floor": Job(("scripts/collect.py", "floor"), "floor"),
    # The two vote jobs share a lock, so they never load the same votes at once.
    "votes-sitting": Job(("scripts/collect.py", "votes", "--only-if-in-session"), "votes"),
    "votes": Job(("scripts/collect.py", "votes"), "votes"),
    "history": Job(("scripts/collect.py", "history", "--minutes", "50"), "history"),
    # A morning job still going a day later is something to look at, so the next one fails instead of skipping.
    "daily": Job(("scripts/daily.sh",), "daily", busy_fails=True),
    "portraits": Job(("scripts/collect.py", "portraits"), "portraits"),
    "official": Job(("scripts/collect.py", "official"), "official"),
    "ucdp": Job(("scripts/collect.py", "ucdp"), "ucdp"),
    "strip": Job(("scripts/backstage.py", "morning"), "strip"),
}


def _record(url, sql, params):
    """Writes one statement to job_run on its own short connection and returns the row it gives back."""
    con = db.connect(url)
    row = con.execute(sql, params).fetchone()
    con.commit()
    con.close()
    return row


def run(url, name, root):
    """Runs one job in the repo folder `root` unless its lock is held, records the run in job_run, and returns its exit status."""
    if name not in JOBS:
        raise ValueError(f"no job named {name}; the jobs are {', '.join(JOBS)}")
    job = JOBS[name]
    root = Path(root)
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
            return BUSY
        (run_id,) = _record(url, "INSERT INTO job_run (job) VALUES (%s) RETURNING id", (name,))
        program = [sys.executable] if job.command[0].endswith(".py") else ["bash"]
        env = {**os.environ, "SBM_DATABASE_URL": url, "SBM_PYTHON": sys.executable}
        process = subprocess.Popen([*program, *job.command], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        tail = deque(maxlen=TAIL)
        for line in process.stdout:
            sys.stdout.write(line)
            tail.append(line)
        status = process.wait()
        result, error = ("succeeded", None) if status == 0 else ("failed", f"exit {status}\n{''.join(tail)}")
        _record(url, "UPDATE job_run SET finished_at = now(), result = %s, error = %s WHERE id = %s RETURNING id", (result, error, run_id))
        return status
