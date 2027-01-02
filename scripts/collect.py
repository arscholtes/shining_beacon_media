#!/usr/bin/env python3
"""Fetch one online source into the archive and load it into the store named by SBM_DATABASE_URL.

usage: python3 scripts/collect.py bills [--congress 119]
       python3 scripts/collect.py votes [--congress 119 --session 2] [--only-if-in-session]
       python3 scripts/collect.py votes --name-bills  (once: the bill each stored vote's saved file names; downloads nothing)
       python3 scripts/collect.py floor [--today 2026-11-16]
       python3 scripts/collect.py portraits
       python3 scripts/collect.py official  (the titles of U.S. government notices, from each office's feed)
       python3 scripts/collect.py ucdp      (armed conflicts, their parties and this year's events, from UCDP)
       python3 scripts/collect.py history [--congress 118 --oldest 1] [--minutes 50] [--status]
       python3 scripts/collect.py detect    (records every event the store shows; the daily job's last step)

Congress and session default to the ones sitting today; for history, --congress is the newest past Congress to load
and defaults to the one before."""
import argparse, os, sys, time
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, editorial, events, history
from sbm_data.loaders import commons_portraits, congress_photos, floor, govinfo_bills, official, roll_calls, ucdp

today = date.today()
sitting, sitting_session = roll_calls.sitting(today)
ap = argparse.ArgumentParser()
ap.add_argument("source", choices=["bills", "votes", "floor", "portraits", "official", "ucdp", "history", "detect"])
ap.add_argument("--congress", type=int)
ap.add_argument("--oldest", type=int, default=history.OLDEST, help="history: the oldest Congress to load")
ap.add_argument("--minutes", type=float, default=50, help="history: stop between two roll calls after this long")
ap.add_argument("--status", action="store_true", help="history: print what is held and what failed, and load nothing")
ap.add_argument("--record", default="data/logs/history.json", help="history: the record of parts done and failed")
ap.add_argument("--session", type=int, choices=[1, 2], default=sitting_session)
ap.add_argument("--only-if-in-session", action="store_true", help="votes: do nothing unless a chamber is sitting")
ap.add_argument("--name-bills", action="store_true", help="votes: name the bill each stored vote's saved file names, for votes stored before "
                "that name was kept, and link those whose bill is stored; downloads nothing")
ap.add_argument("--today", default=today.isoformat(), help="floor: any day in the House week to load")
ap.add_argument("--again", action="append", default=[], metavar="SOURCE", help="official: ask a source that was dropped for refusing us, or set aside, such as official-state")
ap.add_argument("--archive", default="data/archive")
a = ap.parse_args()
congress = a.congress or (sitting - 1 if a.source == "history" else sitting)
con = db.connect(os.environ["SBM_DATABASE_URL"])
db.changed.clear()
if a.source == "history" and a.status:
    print(history.report(history.status(con, a.record, congress, a.oldest)))
    sys.exit(0)
started = time.monotonic()
if a.source == "detect":
    result = {}
elif a.source == "bills":
    result = govinfo_bills.load(con, Path(a.archive), congress)
elif a.source == "history":
    result = history.run(con, Path(a.archive), congress, a.oldest, time.monotonic() + a.minutes * 60, a.record)
elif a.source == "floor":
    result = floor.load(con, Path(a.archive), today=a.today)
elif a.source == "official":
    result = official.load(con, Path(a.archive), again=a.again)
elif a.source == "ucdp":
    result = ucdp.load(con, Path(a.archive))
elif a.source == "portraits":
    result = {"official": congress_photos.load(con, Path(a.archive)), "commons": commons_portraits.load(con, Path(a.archive))}
elif a.name_bills:
    result = roll_calls.name_bills(con, Path(a.archive))
elif a.only_if_in_session and not con.execute("SELECT 1 FROM chamber_status WHERE in_session").fetchone():
    sys.exit(0)
else:
    result = roll_calls.load(con, Path(a.archive), congress, a.session)
steps = {"load": time.monotonic() - started}
started = time.monotonic()
refreshed = db.refresh_judgments(con, db.changed)
steps["refresh"] = time.monotonic() - started
started = time.monotonic()
new_events = events.detect(con, None if a.source == "detect" else db.changed)
steps["detect"] = time.monotonic() - started
started = time.monotonic()
new_oddities = editorial.note_oddities(con)
steps["oddities"] = time.monotonic() - started
con.commit()
print(result)
print("seconds:", ", ".join(f"{step} {spent:.1f}" for step, spent in steps.items()))
print("refreshed:", refreshed)
print("new events:", new_events)
print("new oddities:", new_oddities)
print("changed rows:", sum(db.changed.values()))
for table, n in sorted(db.changed.items()):
    print(f"  {table:22s} {n:>8,}")
con.close()
if a.source == "history" and result["new"]:
    sys.exit(f"history: {len(result['new'])} part(s) newly failing; see `collect.py history --status`")
