#!/usr/bin/env python3
"""Draft an episode, add the documents it shows, and publish it once its video is up. Your name comes from SBM_EDITOR; the
store from SBM_DATABASE_URL.

usage: episodes.py draft ID --show yea-or-nay --edition house --bill us-119-hr-11142 --title "..." --question "..."
                         [--dek "..."] [--hook "..."] [--stake "..."] [--ticker "..."]   (--edition is for Yea or Nay only)
       episodes.py source ID --segment "Bill Breakdown" --publisher GovInfo --title "..." --url URL [--dated 2026-11-24]
       episodes.py fact ID --segment "Bill Breakdown" --text "..." --source 1   (a key fact, naming the source it comes from)
       episodes.py list ID
       episodes.py kit ID --chapters "The Question=0:00, Bill Breakdown=2:05, ..." --out FOLDER   (the title and description)
       episodes.py thumbnail ID --out thumbnail.png [--site http://localhost:3213]   (taken by Chrome from the Thumbnail page)
       episodes.py publish ID --date 2026-12-08 --youtube VIDEO_ID
"""
import argparse, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, editorial, publish_kit

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
p = sub.add_parser("draft")
p.add_argument("id")
for name in ("--show", "--bill", "--title", "--question"):
    p.add_argument(name, required=True)
for name in ("--edition", "--dek", "--hook", "--stake", "--ticker"):
    p.add_argument(name)
p = sub.add_parser("source")
p.add_argument("id")
for name in ("--segment", "--publisher", "--title", "--url"):
    p.add_argument(name, required=True)
p.add_argument("--dated")
p = sub.add_parser("fact")
p.add_argument("id")
p.add_argument("--segment", required=True)
p.add_argument("--text", required=True)
p.add_argument("--source", type=int, required=True)
sub.add_parser("list").add_argument("id")
p = sub.add_parser("kit")
p.add_argument("id")
p.add_argument("--chapters", required=True)
p.add_argument("--out", required=True)
p = sub.add_parser("thumbnail")
p.add_argument("id")
p.add_argument("--out", required=True)
p.add_argument("--site", default="http://localhost:3213")
p = sub.add_parser("publish")
p.add_argument("id")
p.add_argument("--date", required=True)
p.add_argument("--youtube", required=True)
a = ap.parse_args()
con = db.connect(os.environ["SBM_DATABASE_URL"])
if a.command == "draft":
    editorial.draft_episode(con, a.id, a.show, a.edition, a.bill, a.title, a.question, a.dek, a.hook, a.stake, a.ticker)
    print(f"drafted {a.id}")
elif a.command == "source":
    position = editorial.add_episode_source(con, a.id, a.segment, a.publisher, a.title, a.url, a.dated)
    print(f"source {position} added to {a.id}")
elif a.command == "fact":
    position = editorial.add_episode_fact(con, a.id, a.segment, a.text, a.source)
    print(f"key fact {position} added to {a.id}")
elif a.command == "list":
    title, published = con.execute("SELECT title, published FROM media_item WHERE id = %s", (a.id,)).fetchone()
    print(f"{a.id}: {title} ({'published ' + published if published else 'draft'})")
    for s in editorial.episode_sources(con, a.id):
        print(f"  {s['segment']}: {s['title']} · {s['publisher']}{', ' + s['dated'] if s['dated'] else ''} · {s['url']}")
    for f in editorial.episode_facts(con, a.id):
        print(f"  {f['segment']} fact: {f['text']} · from {f['title']}, {f['publisher']}")
elif a.command == "kit":
    folder = Path(a.out)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "title.txt").write_text(publish_kit.title(con, a.id) + "\n")
    (folder / "description.txt").write_text(publish_kit.description(con, a.id, a.chapters) + "\n")
    print(f"wrote {folder / 'title.txt'} and {folder / 'description.txt'}")
elif a.command == "thumbnail":
    publish_kit.take_thumbnail(a.site, a.id, a.out)
    print(f"took the thumbnail into {a.out}")
elif a.command == "publish":
    editorial.publish_episode(con, a.id, os.environ["SBM_EDITOR"], a.date, a.youtube)
    print(f"published {a.id}")
con.close()
