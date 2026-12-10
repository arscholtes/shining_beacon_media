#!/usr/bin/env python3
"""Write the design wiki's pages from the canvas snapshots in docs/wiki/canvases/ (write), or list the boards that have
no picture yet and exit 1 when any is missing (check).

usage: design_wiki.py write | check [--wiki docs/wiki]
"""
import argparse, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from sbm_data import design_wiki

ap = argparse.ArgumentParser()
ap.add_argument("action", choices=["write", "check"])
ap.add_argument("--wiki", default=str(ROOT / "docs" / "wiki"), help="the wiki folder; the repo's own by default")
a = ap.parse_args()
folder = Path(a.wiki)
if a.action == "write":
    changed = design_wiki.write(folder, (ROOT / "docs" / "BUILD_BRIEF.md").read_text(), (ROOT / "web" / "lib" / "routes.ts").read_text())
    print("\n".join(f"wrote {name}" for name in changed) or "no page changed")
else:
    missing = design_wiki.missing_pictures(folder)
    print("\n".join(missing + [f"{len(missing)} boards have no picture"]))
    sys.exit(1 if missing else 0)
