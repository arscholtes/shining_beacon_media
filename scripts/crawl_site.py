#!/usr/bin/env python3
"""Crawl our own site from a list of starting paths and write every page and finding as JSON. The total scan's second pass.

usage: python3 scripts/crawl_site.py --base http://localhost:3215 --seeds seeds.txt --out crawl.json [--per-pattern 5] [--deep] [--seed 7]

A seed line is a path, or "<status> <path>" when the page should answer with that status. Blank lines and lines
starting with # are skipped. Only this machine is crawled; findings are printed by kind and do not change the exit code."""
import argparse, json, sys
from collections import Counter
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import site_crawl

ROUTES = Path(__file__).resolve().parent.parent / "web" / "lib" / "routes.ts"

ap = argparse.ArgumentParser()
ap.add_argument("--base", required=True, help="the scan server, on this machine")
ap.add_argument("--seeds", required=True, type=Path, help="a file of starting paths")
ap.add_argument("--out", required=True, type=Path, help="where to write the pages and findings as JSON")
ap.add_argument("--per-pattern", type=int, default=site_crawl.PER_PATTERN, help="links of one pattern to follow")
ap.add_argument("--deep", action="store_true", help="follow every link")
ap.add_argument("--seed", type=int, help="repeat an earlier scan's random choices")
a = ap.parse_args()
seeds = [line.strip() for line in a.seeds.read_text().splitlines() if line.strip() and not line.startswith("#")]
result = site_crawl.crawl(a.base, seeds, site_crawl.site_patterns(ROUTES.read_text()), a.per_pattern, a.deep, a.seed)
a.out.write_text(json.dumps(result, indent=1))
print(f"pages: {len(result['pages'])}  patterns: {len({p['pattern'] for p in result['pages']})}")
print("findings:", dict(Counter(f["kind"] for f in result["findings"])) or "none")
