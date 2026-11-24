#!/usr/bin/env python3
"""Fetch one online source into the archive and load it into the store named by SBM_DATABASE_URL.

usage: python3 scripts/collect.py bills [--congress 119]
       python3 scripts/collect.py votes [--congress 119 --session 2] [--only-if-in-session]
       python3 scripts/collect.py floor [--today 2026-11-16]

Congress and session default to the ones sitting today."""
import argparse, os, sys
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, events
from sbm_data.loaders import floor, govinfo_bills, roll_calls

today = date.today()
term_year = today.year - (1 if (today.month, today.day) < (1, 3) else 0)   # a Congress convenes on January 3
ap = argparse.ArgumentParser()
ap.add_argument("source", choices=["bills", "votes", "floor"])
ap.add_argument("--congress", type=int, default=(term_year - 1789) // 2 + 1)
ap.add_argument("--session", type=int, choices=[1, 2], default=2 - term_year % 2)
ap.add_argument("--only-if-in-session", action="store_true", help="votes: do nothing unless a chamber is sitting")
ap.add_argument("--today", default=today.isoformat(), help="floor: any day in the House week to load")
ap.add_argument("--archive", default="data/archive")
a = ap.parse_args()
con = db.connect(os.environ["SBM_DATABASE_URL"])
db.changed.clear()
if a.source == "bills":
    result = govinfo_bills.load(con, Path(a.archive), a.congress)
elif a.source == "floor":
    result = floor.load(con, Path(a.archive), today=a.today)
elif a.only_if_in_session and not con.execute("SELECT 1 FROM chamber_status WHERE in_session").fetchone():
    sys.exit(0)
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
