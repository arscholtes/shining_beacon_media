#!/usr/bin/env python3
"""Open a topic the site follows, say which bills belong to it, and give it its one dated fact. Your name comes from
SBM_EDITOR; the store from SBM_DATABASE_URL.

usage: topics.py open ID --name "The War Over Budget" [--kicker "Art. I, Sec. 9"] [--line "..."]
       topics.py add ID BILL_ID [BILL_ID ...]
       topics.py date ID --date 2026-12-11 --label "Funding runs through" --source URL
       topics.py close ID
       topics.py list ID
"""
import argparse, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, editorial

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
p = sub.add_parser("open")
p.add_argument("id")
p.add_argument("--name", required=True)
p.add_argument("--kicker")
p.add_argument("--line")
p = sub.add_parser("add")
p.add_argument("id")
p.add_argument("bills", nargs="+")
p = sub.add_parser("date")
p.add_argument("id")
for name in ("--date", "--label", "--source"):
    p.add_argument(name, required=True)
sub.add_parser("close").add_argument("id")
sub.add_parser("list").add_argument("id")
args = ap.parse_args()

con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "list":
    for identifier, title, status, added_by in editorial.topic_bills(con, args.id):
        print(f"{identifier}  {title}  |  {status}  |  added by {added_by}")
else:
    editor = os.environ["SBM_EDITOR"]
    if args.command == "open":
        editorial.open_topic(con, args.id, args.name, editor, kicker=args.kicker, line=args.line)
    elif args.command == "add":
        for bill_id in args.bills:
            editorial.add_topic_bill(con, args.id, bill_id, editor)
    elif args.command == "date":
        editorial.set_topic_date(con, args.id, args.date, args.label, args.source, editor)
    else:
        editorial.close_topic(con, args.id, editor)
con.close()
