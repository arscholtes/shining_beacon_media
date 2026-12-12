#!/usr/bin/env python3
"""Add a passage a lesson may rest on, and list them. Your name comes from SBM_EDITOR; the store from SBM_DATABASE_URL.

usage: lessons.py passage ID --label "Constitution, Article I, Section 7, Clause 2" --words "..." --url URL [--archive data/archive]
       lessons.py passages
"""
import argparse, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, lessons

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
p = sub.add_parser("passage")
p.add_argument("id")
p.add_argument("--label", required=True)
p.add_argument("--words", required=True)
p.add_argument("--url", required=True)
p.add_argument("--archive", default="data/archive")
sub.add_parser("passages")
args = ap.parse_args()

con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "passage":
    print(lessons.add_passage(con, args.archive, args.id, args.label, args.words, args.url, os.environ["SBM_EDITOR"]))
else:
    for passage_id, label, url, added_by in lessons.passages(con):
        print(f"{passage_id}  |  {label}  |  {url}  |  added by {added_by}")
con.close()
