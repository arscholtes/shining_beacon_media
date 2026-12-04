#!/usr/bin/env python3
"""Write the Yea or Nay scene collection and the 4K profile into OBS for one episode, beside the existing collection and
profile, which it uses as templates and never changes. The store comes from SBM_DATABASE_URL. Quit OBS first.

usage: obs_setup.py --episode yon-001 [--template Untitled] [--site http://localhost:3213] [--takes ~/Movies/shining-beacon/takes]
                    [--obs-dir "~/Library/Application Support/obs-studio/basic"]
"""
import argparse, hashlib, json, os, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, obs

OBS_DIR = Path.home() / "Library/Application Support/obs-studio/basic"

ap = argparse.ArgumentParser()
ap.add_argument("--episode", required=True)
ap.add_argument("--template", default="Untitled", help="the existing collection and profile to copy the camera, microphone and settings from")
ap.add_argument("--site", default="http://localhost:3213")
ap.add_argument("--takes", default=str(Path.home() / "Movies/shining-beacon/takes"), help="where recordings go")
ap.add_argument("--obs-dir", default=str(OBS_DIR))
a = ap.parse_args()
folder = Path(a.obs_dir).expanduser()
templates = [folder / "scenes" / f"{a.template}.json", folder / "profiles" / a.template / "basic.ini"]
fingerprint = lambda: [hashlib.sha256(p.read_bytes()).hexdigest() for p in templates]
before = fingerprint()

con = db.connect(os.environ["SBM_DATABASE_URL"])
segments, documents = obs.episode_inputs(con, a.episode)
con.close()
built = obs.collection(json.loads(templates[0].read_text()), a.episode, segments, documents, a.site)
running = folder.resolve() == OBS_DIR.resolve() and subprocess.run(["pgrep", "-x", "obs"], capture_output=True).returncode == 0
Path(a.takes).expanduser().mkdir(parents=True, exist_ok=True)
obs.write(folder, built, obs.profile(templates[1].read_text(), Path(a.takes).expanduser()), running)

print(f"wrote collection '{obs.COLLECTION}': {len(built['scene_order'])} scenes, documents for {len(documents)} segment(s)")
print(f"wrote profile '{obs.PROFILE}': {obs.WIDTH} by {obs.HEIGHT} at 30 frames, recording into {a.takes}")
print(f"'{a.template}' collection and profile unchanged: {'yes' if fingerprint() == before else 'NO'}")
if fingerprint() != before:
    sys.exit("the template changed while this ran")
