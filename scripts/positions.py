#!/usr/bin/env python3
"""Enter and review stated positions, and close notes on odd parts of the record. Your name comes from SBM_EDITOR; the store
from SBM_DATABASE_URL.

usage: positions.py propose --person bioguide:S000148 --bill us-119-hr-1 --position nay --stated-at 2025-02-01 \\
                            --source-url https://... --quote "..." [--scope passage] [--source-kind statement]
       positions.py list
       positions.py waiting                         (notes on odd parts of the record pending over a week; silent when none)
       positions.py approve ID
       positions.py reject ID --note "why"
       positions.py resolve ID --note "what was done"     (a source oddity: kept as published, reported, fixed)
       positions.py correct --entity stated_position:12 --was "..." --now "..."
"""
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sbm_data import db, editorial, events

ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="command", required=True)
p = sub.add_parser("propose")
p.add_argument("--person", required=True, help="scheme:value, e.g. bioguide:S000148 or lis:S270")
p.add_argument("--bill", required=True)
p.add_argument("--position", required=True, choices=editorial.POSITIONS)
p.add_argument("--stated-at", required=True)
p.add_argument("--source-url", required=True)
p.add_argument("--quote", required=True)
p.add_argument("--scope", default="passage", choices=editorial.SCOPES)
p.add_argument("--source-kind", default="statement")
p.add_argument("--archive", default="data/archive")
sub.add_parser("list")
sub.add_parser("waiting")
sub.add_parser("approve").add_argument("id", type=int)
p = sub.add_parser("reject")
p.add_argument("id", type=int)
p.add_argument("--note", required=True)
p = sub.add_parser("resolve")
p.add_argument("id", type=int)
p.add_argument("--note", required=True)
p = sub.add_parser("correct")
p.add_argument("--entity", required=True, help="type:id")
p.add_argument("--was", required=True)
p.add_argument("--now", required=True)
a = ap.parse_args()

con = db.connect(os.environ["SBM_DATABASE_URL"])
if a.command == "list":
    for row in con.execute("SELECT id, kind, created_by, source_url, proposed FROM review_item WHERE status = 'pending' ORDER BY id"):
        print(row[0], row[1], row[2], row[3], json.dumps(row[4]))
    sys.exit()
if a.command == "waiting":
    found = editorial.waiting(con)
    total = sum(notes for _, notes, _ in found)
    if total:
        print(f"Shining Beacon: {total} note{'s' if total > 1 else ''} on an odd part of the record "
              f"{'have' if total > 1 else 'has'} waited more than a week. Close each with positions.py resolve ID --note \"what was done\".")
        for kind, notes, oldest in found:
            print(f"  {kind}: {notes}, waiting since {oldest}")
    sys.exit()
editor = os.environ["SBM_EDITOR"]
if a.command == "propose":
    scheme, value = a.person.split(":", 1)
    person = db.person_for(con, scheme, value)
    if not person:
        sys.exit(f"no person with {scheme} id {value}")
    proposed = {"person_id": person, "bill_id": a.bill, "position": a.position, "stated_at": a.stated_at, "quote": a.quote,
                "scope": a.scope, "source_kind": a.source_kind}
    print("queued as review item", editorial.propose_position(con, Path(a.archive), proposed, a.source_url, editor))
elif a.command == "approve":
    print("stated position", editorial.approve(con, a.id, editor))
    print("new events:", events.detect(con))
    con.commit()
elif a.command == "reject":
    editorial.reject(con, a.id, editor, a.note)
elif a.command == "resolve":
    editorial.resolve(con, a.id, editor, a.note)
else:
    entity_type, entity_id = a.entity.split(":", 1)
    editorial.correct(con, entity_type, entity_id, a.was, a.now, editor)
