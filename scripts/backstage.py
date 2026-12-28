#!/usr/bin/env python3
"""Check a week of Backstage strips, store it, approve it and list what is stored. Your name comes from SBM_EDITOR; the store
from SBM_DATABASE_URL. `check` needs neither.

usage: backstage.py check WEEK.json          (prints each problem and exits 1 when refused)
       backstage.py store WEEK.json          (checked again; stored as drafts)
       backstage.py list
       backstage.py approve 2026-11-02       (the week from that Monday; each strip shows from its own date)
       backstage.py withdraw 2026-11-05      (takes one day's strip off the site)
"""
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import backstage, db

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
for name in ("check", "store"):
    sub.add_parser(name).add_argument("week", type=Path)
sub.add_parser("list")
for name in ("approve", "withdraw"):
    sub.add_parser(name).add_argument("day")
args = ap.parse_args()


def refuse(problems):
    print("\n".join(problems))
    sys.exit(1)


if args.command == "check":
    week = json.loads(args.week.read_text())
    problems = backstage.problems_in(week)
    if problems:
        refuse(problems)
    count = len(week["strips"])
    print(f"{count} strip passes the check" if count == 1 else f"{count} strips pass the check")
    sys.exit(0)

con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "store":
    try:
        days = backstage.store(con, json.loads(args.week.read_text()))
    except backstage.Refused as refused:
        refuse(refused.problems)
    print("\n".join(f"stored {day}" for day in days))
elif args.command == "list":
    for day, show, writer, approved_by in backstage.strips(con):
        print(f"{day}  {show}  |  " + (f"approved by {approved_by}" if approved_by else f"draft by {writer}"))
elif args.command == "approve":
    print("\n".join(f"approved {day}" for day in backstage.approve(con, args.day, os.environ["SBM_EDITOR"])))
else:
    backstage.withdraw(con, args.day)
con.close()
