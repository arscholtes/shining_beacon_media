#!/usr/bin/env python3
"""Fetch one online source into the archive and load it into the store named by SBM_DATABASE_URL.

usage: python3 scripts/collect.py bills --congress 119 [--archive data/archive]
       python3 scripts/collect.py votes --congress 119 --session 2"""
import argparse, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, events
from sbm_data.loaders import govinfo_bills, roll_calls

ap = argparse.ArgumentParser()
ap.add_argument("source", choices=["bills", "votes"])
ap.add_argument("--congress", type=int, required=True)
ap.add_argument("--session", type=int, choices=[1, 2], help="votes only")
ap.add_argument("--archive", default="data/archive")
a = ap.parse_args()
con = db.connect(os.environ["SBM_DATABASE_URL"])
db.changed.clear()
if a.source == "bills":
    result = govinfo_bills.load(con, Path(a.archive), a.congress)
else:
    result = roll_calls.load(con, Path(a.archive), a.congress, a.session)
new_events = events.detect(con)
con.commit()
print(result)
print("new events:", new_events)
print("changed rows:", sum(db.changed.values()))
for table, n in sorted(db.changed.items()):
    print(f"  {table:22s} {n:>8,}")
con.close()
