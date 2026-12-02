#!/usr/bin/env python3
"""Add to a total scan's report and draw it again. The skill calls this after every check.

usage: python3 scripts/scan_report.py <scan folder> finding <broken|wrong|stale|cosmetic> <title> <where> <how to see it> [evidence ...]
       python3 scripts/scan_report.py <scan folder> check <pass 1-4> <name> <pass|fail|warn|skip> [detail]
       python3 scripts/scan_report.py <scan folder> pass <pass 1-4> <waiting|running|done>
       python3 scripts/scan_report.py <scan folder> covered <what> <detail>
       python3 scripts/scan_report.py <scan folder> done"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import scan_report

folder, action, *rest = sys.argv[1:]
if action == "finding":
    scan_report.add_finding(folder, *rest[:4], evidence=rest[4:])
elif action == "check":
    scan_report.add_check(folder, *rest)
elif action == "pass":
    scan_report.set_pass(folder, *rest)
elif action == "covered":
    scan_report.cover(folder, *rest)
elif action == "done":
    scan_report.finish(folder)
else:
    sys.exit(f"unknown action {action!r}; see the usage at the top of this file")
