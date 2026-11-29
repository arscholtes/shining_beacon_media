#!/usr/bin/env python3
"""Load the open sources into the Postgres store named by SBM_DATABASE_URL.

usage: python3 scripts/build_db.py --sources data/raw [--congress-watch ../congress-watch/data/members.json]
       (run scripts/fetch_sources.sh first)"""
import argparse, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import build
from sbm_data.db import connect, refresh_judgments

ap = argparse.ArgumentParser()
ap.add_argument("--sources", default="data/raw")
ap.add_argument("--congress-watch", help="120th Congress roster; left out of the build when not given")
a = ap.parse_args()
con = connect(os.environ["SBM_DATABASE_URL"])
result = build.run(con, Path(a.sources), a.congress_watch)
refreshed = refresh_judgments(con, result["changed"])
con.commit()
for name, (loaded, seconds) in result["steps"].items():
    print(f"{name:34s} {loaded}  ({seconds:.1f}s)")
for t in ("jurisdiction", "body", "person", "term", "social_account", "committee", "committee_membership", "congress"):
    print(f"  {t:22s} {con.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0]:>8,}")
print("refreshed:", refreshed)
print("changed rows:", sum(result["changed"].values()))
for table, n in sorted(result["changed"].items()):
    print(f"  {table:22s} {n:>8,}")
print("removed rows:", sum(result["removed"].values()))
for table, n in sorted(result["removed"].items()):
    print(f"  {table:22s} {n:>8,}")
remaining = {t: con.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in result["removed"]}
for table, n, before in build.large_removals(result["removed"], remaining):
    print(f"large removal: {table} lost {n:,} of {before:,} rows ({n / before:.1%})")
con.close()

