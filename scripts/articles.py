#!/usr/bin/env python3
"""Store a writer's draft about one roll call, list the articles, publish one, and withdraw one. Your name comes from SBM_EDITOR; the
store from SBM_DATABASE_URL.

usage: articles.py store DRAFT.json VOTE_ID           (prints its id; prints each problem and exits 1 when refused)
       articles.py list
       articles.py publish ID --date 2026-12-09
       articles.py withdraw ID --reason "It gave the wrong count."   (takes a published article off the site)
"""
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, editorial

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
p = sub.add_parser("store")
p.add_argument("draft", type=Path)
p.add_argument("vote_id")
sub.add_parser("list")
p = sub.add_parser("publish")
p.add_argument("id")
p.add_argument("--date", required=True)
p = sub.add_parser("withdraw")
p.add_argument("id")
p.add_argument("--reason", required=True)
args = ap.parse_args()

con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "store":
    try:
        print(editorial.store_article(con, json.loads(args.draft.read_text()), args.vote_id))
    except editorial.Refused as refused:
        for problem in refused.problems:
            print(problem)
        sys.exit(1)
elif args.command == "list":
    for media_id, writer, headline, published, published_by, edited_by, withdrawn_at, withdrawn_by, reason in editorial.articles(con):
        state = f"published {published} by {published_by}" if published else "draft"
        print(f"{media_id}  {writer}  |  {headline}  |  {state}" + (f"  |  edited by {edited_by}" if edited_by else "")
              + (f"  |  withdrawn {withdrawn_at:%Y-%m-%d} by {withdrawn_by}: {reason}" if withdrawn_at else ""))
elif args.command == "publish":
    editorial.publish_article(con, args.id, os.environ["SBM_EDITOR"], args.date)
else:
    editorial.withdraw_article(con, args.id, os.environ["SBM_EDITOR"], args.reason)
con.close()
