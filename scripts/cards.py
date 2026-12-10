#!/usr/bin/env python3
"""Print the record's answer to one question as JSON: the cards becs, the co-host, reads. The questions run read-only.

usage: cards.py bill us-119-hr-1
       cards.py roll_call us-119-1-h-31
       cards.py member A000375
       cards.py votes A000375 [--bill us-119-hr-1] [--limit 20]
       cards.py topic budget
       cards.py search "clean water" [--limit 10]

The store comes from SBM_DATABASE_URL. An id the record does not hold is named on stderr, with exit status 1.
"""
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import cards, db

ap = argparse.ArgumentParser()
ap.add_argument("form", choices=cards.FORMS)
ap.add_argument("key", help="the id it is about; for a search, the words")
ap.add_argument("--limit", type=int, help="most cards for votes or a search")
ap.add_argument("--bill", help="votes only: keep to this bill")
args = ap.parse_args()

options = {name: value for name, value in (("limit", args.limit), ("bill", args.bill)) if value is not None}
con = db.connect(os.environ["SBM_DATABASE_URL"])
con.read_only = True
try:
    answer = cards.ask(con, args.form, args.key, **options)
except LookupError as missing:
    sys.exit(f"cards.py: {missing.args[0]}")
finally:
    con.close()
print(json.dumps(answer, indent=2, ensure_ascii=False))
