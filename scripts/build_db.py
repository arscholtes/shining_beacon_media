#!/usr/bin/env python3
"""Build data/build/shining_beacon.db from local copies of the open sources.

usage: python3 scripts/build_db.py --sources data/raw [--congress-watch ../congress-watch/data/members.json]
       (run scripts/fetch_sources.sh first)"""
import argparse, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data.db import connect
from sbm_data.loaders import geo, federal_structure, congress_legislators, congress_watch, openstates_people, territories

ap = argparse.ArgumentParser()
ap.add_argument("--sources", default="data/raw")
ap.add_argument("--congress-watch", default="../congress-watch/data/members.json")
ap.add_argument("--out", default="data/build/shining_beacon.db")
a = ap.parse_args()
out = Path(a.out); out.parent.mkdir(parents=True, exist_ok=True)
if out.exists():
    out.unlink()
con = connect(out)
con.execute("PRAGMA foreign_keys = OFF")
src = Path(a.sources)
steps = [
    ("geography", lambda: geo.load(con, src / "fips.csv")),
    ("federal structure", lambda: federal_structure.load(con)),
    ("territories", lambda: territories.load(con)),
    ("Congress since 1789 + presidents", lambda: congress_legislators.load(con, src / "congress-legislators")),
    ("120th Congress roster", lambda: congress_watch.load(con, a.congress_watch) if Path(a.congress_watch).exists() else "skipped (file not found)"),
    ("states, DC, PR + mayors", lambda: openstates_people.load(con, src / "people")),
]
for name, fn in steps:
    t = time.time(); r = fn(); con.commit()
    print(f"{name:34s} {r}  ({time.time()-t:.1f}s)")
bad = con.execute("PRAGMA foreign_key_check").fetchall()
print("foreign-key problems:", len(bad))
for t in ("jurisdiction", "body", "person", "term", "social_account", "committee", "committee_membership", "congress"):
    print(f"  {t:22s} {con.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0]:>8,}")
con.execute("VACUUM"); con.close()
print("wrote", out)
