"""scripts/daily.sh, run with stand-ins for its three steps: what it prints, what it logs, and when it stops."""
import os
import shutil
import subprocess
import sys

from conftest import ROOT

STEPS = {
    "scripts/fetch_sources.sh": '#!/usr/bin/env bash\necho fetched\nif [ "${FAIL:-}" = sources ]; then echo "fatal: unable to access github.com" >&2; exit 1; fi\n',
    "scripts/build_db.py": 'import os, sys\nprint("built", *sys.argv[1:])\nprint(os.environ.get("BUILD_SAYS", ""))\nsys.exit(os.environ.get("FAIL") == "build")\n',
    "scripts/collect.py": 'import os, sys\nprint("collected", *sys.argv[1:])\nsys.exit(os.environ.get("FAIL") == "bills")\n',
}


def daily(tmp_path, drop=(), **env):
    (tmp_path / "scripts").mkdir(parents=True)
    shutil.copy(ROOT / "scripts" / "daily.sh", tmp_path / "scripts" / "daily.sh")
    for path, text in STEPS.items():
        (tmp_path / path).write_text(text)
        (tmp_path / path).chmod(0o755)
    base = {k: v for k, v in os.environ.items() if k not in drop}
    result = subprocess.run(["bash", str(tmp_path / "scripts" / "daily.sh")], capture_output=True, text=True,
                            env={**base, "SBM_DATABASE_URL": "postgresql:///not-used", "SBM_PYTHON": sys.executable, **env})
    logs = sorted((tmp_path / "data" / "logs").glob("daily-*.log"))
    return result, logs[-1].read_text() if logs else ""


def test_a_clean_run_prints_nothing_and_logs_every_step_in_order(tmp_path):
    result, log = daily(tmp_path)
    assert result.returncode == 0, result.stdout + result.stderr
    assert result.stdout == "" and result.stderr == ""
    assert log.index("fetched") < log.index("built") < log.index("collected bills")


def test_a_failing_build_stops_the_run_and_says_which_step(tmp_path):
    result, log = daily(tmp_path, FAIL="build")
    assert result.returncode != 0
    assert "build" in result.stdout and "built" in result.stdout
    assert "collected" not in log


def test_a_failed_download_stops_the_run_before_the_build(tmp_path):
    result, log = daily(tmp_path, FAIL="sources")
    assert result.returncode != 0
    assert "unable to access github.com" in result.stdout
    assert "built" not in log


def test_a_large_removal_is_printed(tmp_path):
    line = "large removal: term lost 812 of 72,408 rows (1.1%)"
    result, _ = daily(tmp_path, BUILD_SAYS=line)
    assert result.returncode == 0
    assert result.stdout.strip() == line


def test_the_roster_is_passed_to_the_build_when_one_is_configured(tmp_path):
    _, log = daily(tmp_path / "with", SBM_CONGRESS_WATCH="/rosters/members.json")
    assert "built --congress-watch /rosters/members.json" in log
    _, log = daily(tmp_path / "without", drop=("SBM_CONGRESS_WATCH",))
    assert "built\n" in log


def test_a_run_with_no_database_named_stops_and_says_so(tmp_path):
    result, _ = daily(tmp_path, drop=("SBM_DATABASE_URL",), SBM_DATABASE_URL="")
    assert result.returncode != 0
    assert "SBM_DATABASE_URL" in result.stdout + result.stderr
