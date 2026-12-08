#!/usr/bin/env bash
# The morning job: pull the open datasets, rebuild the store, load the current Congress's bills, and record every
# event the store shows.
# Every line of output goes to data/logs/daily-<date and time>.log. The scheduler sends whatever this
# prints, so it prints only what needs a person: a step that failed, or a table the build says lost
# more than 1% of its rows. It exits non-zero when a step fails.
#
# Reads SBM_DATABASE_URL, and optionally SBM_PYTHON (the interpreter with this repo's packages) and
# SBM_CONGRESS_WATCH (the 120th Congress roster). Safe to run again at any time.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${SBM_DATABASE_URL:?SBM_DATABASE_URL is not set}"
python="${SBM_PYTHON:-python3}"
mkdir -p data/logs
log="data/logs/daily-$(date +%Y-%m-%d-%H%M%S).log"

run() {  # Runs one step with its output in the log. On failure prints the step and the log's end, and stops.
  local step="$1"; shift
  echo "== $step $(date '+%Y-%m-%d %H:%M:%S')" >>"$log"
  if ! "$@" >>"$log" 2>&1; then
    echo "daily build: the $step step failed. The end of $log:"
    tail -n 20 "$log"
    exit 1
  fi
}

run sources bash scripts/fetch_sources.sh  # through bash: git records the file as not executable
if [ -n "${SBM_CONGRESS_WATCH:-}" ]; then
  run build "$python" scripts/build_db.py --congress-watch "$SBM_CONGRESS_WATCH"
else
  run build "$python" scripts/build_db.py
fi
run bills "$python" scripts/collect.py bills  # after the build: the bill loader stops on a sponsor it does not know yet
run detect "$python" scripts/collect.py detect  # the build writes outside a collect run, which looks only where it wrote
grep '^large removal:' "$log" || true
