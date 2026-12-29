#!/usr/bin/env python3
"""Open a topic the site follows, say which bills belong to it, give it its one dated fact, and keep what is known about it.
Your name comes from SBM_EDITOR; the store from SBM_DATABASE_URL.

usage: topics.py open ID --name "The War Over Budget" [--kicker "Art. I, Sec. 9"] [--line "..."]
       topics.py add ID BILL_ID [BILL_ID ...]
       topics.py date ID --date 2026-12-11 --label "Funding runs through" --source URL
       topics.py facts ID FACTS.json      (all or none; a fact already there is left alone)
       topics.py watch ID WORD [WORD ...]      (lists the government notices whose title holds one)
       topics.py withdraw FACT_ID --now "..."      (off the page, into the corrections log)
       topics.py close ID
       topics.py list ID

FACTS.json is a list. Times are Eastern, and "time" is left out when it is not known:
  {"day": "2026-11-20", "time": "01:57", "says": "...", "by": "...", "source": "https://...", "war_powers": "hostilities"}
  {"unknown": "..."}
"war_powers" is only for the moment forces entered hostilities ("hostilities") and the president's written report ("report").
"""
import argparse, json, os, sys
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
p = sub.add_parser("facts")
p.add_argument("id")
p.add_argument("file", type=Path)
p = sub.add_parser("watch")
p.add_argument("id")
p.add_argument("words", nargs="+")
p = sub.add_parser("withdraw")
p.add_argument("fact", type=int)
p.add_argument("--now", required=True)
sub.add_parser("close").add_argument("id")
sub.add_parser("list").add_argument("id")
args = ap.parse_args()

con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "list":
    for identifier, title, status, added_by in editorial.topic_bills(con, args.id):
        print(f"{identifier}  {title}  |  {status}  |  added by {added_by}")
    for fact_id, day, clock, says, said_by, added_by in editorial.topic_facts(con, args.id):
        print(f"{fact_id}  {' '.join(filter(None, (day, clock))) or 'not known'}  {says}  |  {said_by or 'no source'}  |  added by {added_by}")
else:
    editor = os.environ["SBM_EDITOR"]
    if args.command == "open":
        editorial.open_topic(con, args.id, args.name, editor, kicker=args.kicker, line=args.line)
    elif args.command == "add":
        for bill_id in args.bills:
            editorial.add_topic_bill(con, args.id, bill_id, editor)
    elif args.command == "date":
        editorial.set_topic_date(con, args.id, args.date, args.label, args.source, editor)
    elif args.command == "facts":
        added = editorial.add_topic_facts(con, args.id, json.loads(args.file.read_text()), editor)
        print(f"added {len(added)} facts")
    elif args.command == "watch":
        editorial.watch_topic(con, args.id, args.words, editor)
    elif args.command == "withdraw":
        editorial.withdraw_topic_fact(con, args.fact, args.now, editor)
    else:
        editorial.close_topic(con, args.id, editor)
con.close()
