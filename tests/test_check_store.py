"""scripts/check_store.py: the collectors' image runs it before the scheduler, so a store it cannot open stops the start."""
import os
import subprocess
import sys

from conftest import ROOT

SECRET = "not-a-real-credential"


def check(url):
    """Runs the check against a database address and returns the finished process."""
    return subprocess.run([sys.executable, str(ROOT / "scripts" / "check_store.py")], capture_output=True, text=True,
                          env={**os.environ, "SBM_DATABASE_URL": url})


def test_a_store_that_opens_passes_and_holds_the_run_record(con, database_url):
    con.execute("DROP TABLE job_run")
    con.execute("DELETE FROM schema_applied")
    con.commit()
    run = check(database_url)
    assert run.returncode == 0, run.stderr
    assert con.execute("SELECT to_regclass('public_record.job_run') IS NOT NULL").fetchone()[0]


def test_a_store_that_cannot_be_opened_fails_and_names_the_setting_and_the_direct_address():
    run = check(f"postgresql://sbm:{SECRET}@127.0.0.1:1/none")
    assert run.returncode != 0
    assert "SBM_DATABASE_URL" in run.stderr and "direct" in run.stderr


def test_a_failure_never_prints_the_address_or_its_credential():
    run = check(f"postgresql://sbm:{SECRET}@127.0.0.1:1/none")
    assert SECRET not in run.stdout + run.stderr
