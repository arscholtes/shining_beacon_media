#!/usr/bin/env python3
"""The pre-flight checks, run before every recording or live session. Prints one line per check, PASS, FAIL, NOTE or YOU,
and exits non-zero when anything fails. The store comes from SBM_DATABASE_URL.

usage: preflight.py --episode yon-001 [--obs-dir FOLDER, OBS's own by default] [--takes ~/Movies/shining-beacon/takes]
"""
import argparse, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, obs, preflight

ap = argparse.ArgumentParser()
ap.add_argument("--episode", required=True)
ap.add_argument("--obs-dir", default=str(obs.OBS_DIR))
ap.add_argument("--takes", default=str(Path.home() / "Movies/shining-beacon/takes"))
a = ap.parse_args()
con = db.connect(os.environ["SBM_DATABASE_URL"])
folder = Path(a.obs_dir).expanduser()
running = folder.resolve() == obs.OBS_DIR.resolve() and obs.running()
found = preflight.run(con, folder, Path(a.takes).expanduser(), a.episode, obs_running=running)
con.close()
for status, name, detail in found:
    print(f"{status:<5} {name}{': ' + detail if detail else ''}")
failures = sum(status == preflight.FAIL for status, _, _ in found)
print(f"\n{failures} failing, {sum(s == preflight.YOU for s, _, _ in found)} for you to check at the desk")
if failures:
    sys.exit(1)
