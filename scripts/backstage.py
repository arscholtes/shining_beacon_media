#!/usr/bin/env python3
"""Check a week of Backstage strips, store it, approve it and list what is stored. Your name comes from SBM_EDITOR; the store
from SBM_DATABASE_URL. `check` needs neither.

usage: backstage.py check WEEK.json          (prints each problem and exits 1 when refused)
       backstage.py store WEEK.json          (checked again; stored as drafts)
       backstage.py list
       backstage.py approve 2026-11-02       (the week from that Monday; each strip shows from its own date)
       backstage.py post 2026-11-05          (one day's draft posts with nobody's approval, and is recorded that way)
       backstage.py morning                  (the 6 a.m. job: posts today's draft, and fails when the evening stored none)
       backstage.py withdraw 2026-11-05      (stops one day's strip: off the site if it is up, and never posted by itself)
       backstage.py video 2026-11-05 VIDEO_ID   (the skit's YouTube video, once it is up)
       backstage.py withdraw-so-far 2026-11-02 yea-or-nay   (takes that week's story so far in one studio off the site)
"""
import argparse, json, os, sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import backstage, db

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
for name in ("check", "store"):
    sub.add_parser(name).add_argument("week", type=Path)
sub.add_parser("list")
sub.add_parser("morning")
for name in ("approve", "post", "withdraw"):
    sub.add_parser(name).add_argument("day")
filmed = sub.add_parser("video")
filmed.add_argument("day")
filmed.add_argument("youtube_id")
words = sub.add_parser("withdraw-so-far")
words.add_argument("day")
words.add_argument("show")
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
    for show, why in (week.get("sits_out") or {}).items():
        print(f"{show} sits this week out: {why}")
    if count > 1 and not backstage.is_whole_week(week):
        print("Not a whole week, so a show left out was not checked for")
    sys.exit(0)

con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "store":
    try:
        week = json.loads(args.week.read_text())
        days = backstage.store(con, week)
    except backstage.Refused as refused:
        refuse(refused.problems)
    print("\n".join([f"stored {day}" for day in days] + [f"stored the story so far in {show}" for show in week.get("so_far") or {}]))
elif args.command == "list":
    for day, show, writer, approved_by in backstage.strips(con):
        print(f"{day}  {show}  |  " + (f"draft by {writer}" if not approved_by else approved_by if approved_by in (backstage.AUTOMATIC, backstage.STOPPED) else f"approved by {approved_by}"))
elif args.command == "approve":
    waiting = [show for show, _, approved_by in backstage.so_far(con, args.day) if approved_by is None]
    days = backstage.approve(con, args.day, os.environ["SBM_EDITOR"])
    print("\n".join([f"approved {day}" for day in days] + [f"approved the story so far in {show}" for show in waiting]))
elif args.command == "post":
    backstage.post(con, args.day)
    print(f"{args.day} posts by itself")
elif args.command == "morning":
    print(backstage.morning(con, datetime.now(ZoneInfo("America/New_York")).date().isoformat()))
elif args.command == "video":
    backstage.add_video(con, args.day, args.youtube_id)
    print(f"{args.day} plays at https://www.youtube.com/watch?v={args.youtube_id}")
elif args.command == "withdraw-so-far":
    backstage.withdraw_so_far(con, args.day, args.show)
else:
    backstage.withdraw(con, args.day)
    print(f"{args.day} is off the site, and won't post by itself")
con.close()
