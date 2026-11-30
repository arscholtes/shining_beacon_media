#!/usr/bin/env python3
"""Fetch one online source into the archive and load it into the store named by SBM_DATABASE_URL.

usage: python3 scripts/collect.py bills [--congress 119]
       python3 scripts/collect.py votes [--congress 119 --session 2] [--only-if-in-session]
       python3 scripts/collect.py floor [--today 2026-11-16]
       python3 scripts/collect.py portraits
       python3 scripts/collect.py history [--congress 118 --oldest 1] [--minutes 50] [--status]

Congress and session default to the ones sitting today; for history, --congress is the newest past Congress to load
and defaults to the one before."""
import argparse, os, sys, time
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, editorial, events, history
from sbm_data.loaders import commons_portraits, congress_photos, floor, govinfo_bills, roll_calls

today = date.today()
term_year = today.year - (1 if (today.month, today.day) < (1, 3) else 0)   # a Congress convenes on January 3
ap = argparse.ArgumentParser()
ap.add_argument("source", choices=["bills", "votes", "floor", "portraits", "history"])
sitting = (term_year - 1789) // 2 + 1
ap.add_argument("--congress", type=int)
ap.add_argument("--oldest", type=int, default=history.OLDEST, help="history: the oldest Congress to load")
ap.add_argument("--minutes", type=float, default=50, help="history: stop between two roll calls after this long")
ap.add_argument("--status", action="store_true", help="history: print what is held and what failed, and load nothing")
ap.add_argument("--record", default="data/logs/history.json", help="history: the record of parts done and failed")
ap.add_argument("--session", type=int, choices=[1, 2], default=2 - term_year % 2)
ap.add_argument("--only-if-in-session", action="store_true", help="votes: do nothing unless a chamber is sitting")
ap.add_argument("--today", default=today.isoformat(), help="floor: any day in the House week to load")
ap.add_argument("--archive", default="data/archive")
a = ap.parse_args()
congress = a.congress or (sitting - 1 if a.source == "history" else sitting)
con = db.connect(os.environ["SBM_DATABASE_URL"])
db.changed.clear()
if a.source == "history" and a.status:
    print(history.report(history.status(con, a.record, congress, a.oldest)))
    sys.exit(0)
if a.source == "bills":
    result = govinfo_bills.load(con, Path(a.archive), congress)
elif a.source == "history":
    result = history.run(con, Path(a.archive), congress, a.oldest, time.monotonic() + a.minutes * 60, a.record)
elif a.source == "floor":
    result = floor.load(con, Path(a.archive), today=a.today)
elif a.source == "portraits":
    result = {"official": congress_photos.load(con, Path(a.archive)), "commons": commons_portraits.load(con, Path(a.archive))}
elif a.only_if_in_session and not con.execute("SELECT 1 FROM chamber_status WHERE in_session").fetchone():
    sys.exit(0)
else:
    result = roll_calls.load(con, Path(a.archive), congress, a.session)
refreshed = db.refresh_judgments(con, db.changed)
new_events = events.detect(con)
new_oddities = editorial.note_oddities(con)
con.commit()
print(result)
print("refreshed:", refreshed)
print("new events:", new_events)
print("new oddities:", new_oddities)
print("changed rows:", sum(db.changed.values()))
for table, n in sorted(db.changed.items()):
    print(f"  {table:22s} {n:>8,}")
con.close()
if a.source == "history" and result["new"]:
    sys.exit(f"history: {len(result['new'])} part(s) newly failing; see `collect.py history --status`")
