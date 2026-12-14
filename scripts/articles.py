#!/usr/bin/env python3
"""Store a writer's draft about one roll call, list the articles, and publish one, or store and publish in one step; or run the article job,
which drafts, checks and posts an article for each new passage vote. Your name comes from SBM_EDITOR; the store from SBM_DATABASE_URL; the
job's API key from ANTHROPIC_API_KEY.

usage: articles.py store DRAFT.json VOTE_ID           (prints its id; prints each problem and exits 1 when refused)
       articles.py list
       articles.py publish ID --date 2026-12-09
       articles.py post DRAFT.json VOTE_ID --date 2026-12-14   (stores and publishes under SBM_EDITOR when the checker passes it)
       articles.py write                                       (the article job; exits 1 when the checker refused a draft twice)
"""
import argparse, functools, json, os, sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, drafting, editorial

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
p = sub.add_parser("store")
p.add_argument("draft", type=Path)
p.add_argument("vote_id")
sub.add_parser("list")
p = sub.add_parser("publish")
p.add_argument("id")
p.add_argument("--date", required=True)
p = sub.add_parser("post")
p.add_argument("draft", type=Path)
p.add_argument("vote_id")
p.add_argument("--date", required=True)
sub.add_parser("write")
args = ap.parse_args()

if args.command == "write":
    publisher, ask = os.environ["SBM_EDITOR"], functools.partial(drafting.ask_claude, os.environ["ANTHROPIC_API_KEY"])
con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "write":
    today = datetime.now(ZoneInfo("America/New_York")).date().isoformat()  # the day the site's readers are in
    done = drafting.write(con, ask, publisher, today)
    for vote_id, writer, result in done:
        print(vote_id, writer, result)
        if result == "refused":
            [problems] = con.execute("SELECT problems FROM article_attempt WHERE vote_event_id = %s", (vote_id,)).fetchone()
            for problem in problems:
                print("  " + problem)
    sys.exit(1 if any(result == "refused" for _, _, result in done) else 0)
if args.command in ("store", "post"):
    draft = json.loads(args.draft.read_text())
    try:
        print(editorial.store_article(con, draft, args.vote_id) if args.command == "store"
              else editorial.post_article(con, draft, args.vote_id, os.environ["SBM_EDITOR"], args.date))
    except editorial.Refused as refused:
        for problem in refused.problems:
            print(problem)
        sys.exit(1)
elif args.command == "list":
    for media_id, writer, headline, published, published_by, edited_by in editorial.articles(con):
        state = f"published {published} by {published_by}" if published else "draft"
        print(f"{media_id}  {writer}  |  {headline}  |  {state}" + (f"  |  edited by {edited_by}" if edited_by else ""))
else:
    editorial.publish_article(con, args.id, os.environ["SBM_EDITOR"], args.date)
con.close()
