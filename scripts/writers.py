#!/usr/bin/env python3
"""Hand a writer its fact sheet, and check its draft before a person reads it. The store comes from SBM_DATABASE_URL.

usage: writers.py sheet VOTE_ID > sheet.json          (the fact sheet for one roll call)
       writers.py check DRAFT.json SHEET.json         (prints each problem; exits 1 when there is one)
"""
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, writers

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
sub.add_parser("sheet").add_argument("vote_id")
p = sub.add_parser("check")
p.add_argument("draft", type=Path)
p.add_argument("sheet", type=Path)
args = ap.parse_args()

if args.command == "sheet":
    con = db.connect(os.environ["SBM_DATABASE_URL"])
    print(json.dumps(writers.fact_sheet(con, args.vote_id), indent=2, ensure_ascii=False))
    con.close()
else:
    problems = writers.check(json.loads(args.draft.read_text()), json.loads(args.sheet.read_text()))
    for problem in problems:
        print(problem)
    sys.exit(1 if problems else 0)
