#!/usr/bin/env python3
"""Add the passages a lesson may rest on, print the sheet a lesson writer is handed, store a lesson writer's draft, list
the lessons, and publish one. Your name comes from SBM_EDITOR; the store from SBM_DATABASE_URL.

usage: lessons.py passage ID --label "Constitution, Article I, Section 7, Clause 2" --words "..." --url URL [--archive data/archive]
       lessons.py passages
       lessons.py sheet LESSON_ID PASSAGE_ID...    (prints the lesson sheet, as JSON)
       lessons.py store DRAFT.json LESSON_ID       (prints its id; prints each problem and exits 1 when refused)
       lessons.py lessons
       lessons.py publish LESSON_ID --date 2026-12-12 [--archive data/archive]

A lesson writer is run with `claude --agent lesson-NAME -p "The lesson sheet is at PATH. Write your lesson."`
"""
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, editorial, lessons

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
p = sub.add_parser("passage")
p.add_argument("id")
p.add_argument("--label", required=True)
p.add_argument("--words", required=True)
p.add_argument("--url", required=True)
p.add_argument("--archive", default="data/archive")
sub.add_parser("passages")
p = sub.add_parser("sheet")
p.add_argument("lesson_id")
p.add_argument("passage_ids", nargs="+")
p = sub.add_parser("store")
p.add_argument("draft", type=Path)
p.add_argument("lesson_id")
sub.add_parser("lessons")
p = sub.add_parser("publish")
p.add_argument("lesson_id")
p.add_argument("--date", required=True)
p.add_argument("--archive", default="data/archive")
args = ap.parse_args()

con = db.connect(os.environ["SBM_DATABASE_URL"])
if args.command == "passage":
    print(lessons.add_passage(con, args.archive, args.id, args.label, args.words, args.url, os.environ["SBM_EDITOR"]))
elif args.command == "passages":
    for passage_id, label, url, added_by in lessons.passages(con):
        print(f"{passage_id}  |  {label}  |  {url}  |  added by {added_by}")
elif args.command == "sheet":
    print(json.dumps(lessons.lesson_sheet(con, args.lesson_id, args.passage_ids), ensure_ascii=False, indent=2))
elif args.command == "store":
    try:
        print(lessons.store_lesson(con, json.loads(args.draft.read_text()), args.lesson_id))
    except editorial.Refused as refused:
        for problem in refused.problems:
            print(problem)
        sys.exit(1)
elif args.command == "lessons":
    for lesson_id, place, title, writer, published, published_by in lessons.lessons(con):
        state = f"published {published} by {published_by}" if published else "draft"
        print(f"{place}. {lesson_id}  {writer}  |  {title}  |  {state}")
else:
    lessons.publish_lesson(con, args.archive, args.lesson_id, os.environ["SBM_EDITOR"], args.date)
con.close()
