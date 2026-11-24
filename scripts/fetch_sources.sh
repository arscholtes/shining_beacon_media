#!/usr/bin/env bash
# Pull the open datasets the build reads. Safe to re-run (updates in place).
set -euo pipefail
cd "$(dirname "$0")/../data/raw"
fetch() { if [ -d "$2/.git" ]; then git -C "$2" pull -q --ff-only; else git clone -q --depth 1 "$1" "$2"; fi; }
fetch https://github.com/unitedstates/congress-legislators.git congress-legislators
fetch https://github.com/openstates/people.git people
curl --fail -sSL -o fips.csv https://raw.githubusercontent.com/kjhealy/fips-codes/master/state_and_county_fips_master.csv
echo "sources ready in data/raw"
