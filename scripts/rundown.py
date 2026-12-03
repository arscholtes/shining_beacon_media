#!/usr/bin/env python3
"""Write the prep sheet for an episode about one bill. The store comes from SBM_DATABASE_URL.

usage: rundown.py us-119-hr-11142 --out sheet.html [--show yea-or-nay] [--state IN]
"""
import argparse, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, rundown

ap = argparse.ArgumentParser()
ap.add_argument("bill")
ap.add_argument("--out", required=True)
ap.add_argument("--show", default="yea-or-nay")
ap.add_argument("--state", help="a state's two-letter code, to set out its members on their own")
a = ap.parse_args()
con = db.connect(os.environ["SBM_DATABASE_URL"])
Path(a.out).write_text(rundown.sheet(con, a.bill, a.show, a.state))
con.close()
print(f"wrote {a.out}")
