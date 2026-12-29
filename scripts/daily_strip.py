#!/usr/bin/env python3
"""The evening's Backstage strip, in two steps, so the store and the writer can be on different computers. `brief` runs beside the store,
which SBM_DATABASE_URL names. `write` needs no store: it asks Claude's own command, on the computer it is run from.

usage: daily_strip.py brief 2027-01-03              (prints what the writer is given for the morning after that day)
       daily_strip.py write BRIEF.json STRIP.json   (writes a file `backstage.py store` takes, or exits 1 and says why there is none)
"""
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, strip_writer, studio_day

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
sub.add_parser("brief").add_argument("day")
writing = sub.add_parser("write")
writing.add_argument("brief", type=Path)
writing.add_argument("strip", type=Path)
args = ap.parse_args()

if args.command == "brief":
    con = db.connect(os.environ["SBM_DATABASE_URL"])
    print(json.dumps(studio_day.brief(con, args.day), indent=1, ensure_ascii=False))
    con.close()
else:
    args.strip.unlink(missing_ok=True)
    try:
        week = strip_writer.write(json.loads(args.brief.read_text()), strip_writer.claude)
    except strip_writer.NotWritten as none:
        sys.exit(str(none))
    args.strip.write_text(json.dumps(week, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {args.strip}")
