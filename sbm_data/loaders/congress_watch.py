"""120th Congress (seated Jan 3, 2027) roster from the congress-watch project: members-elect and holdovers."""
import json

from ..db import add_source, insert_missing, upsert_term
from .geo import state_id
from .congress_legislators import _cd, TERRITORY_OFFICE

SOURCE = "congress-watch"


def load(con, members_json):
    add_source(con, SOURCE, "congress-watch members.json (2026 results, AP-matched as of Nov 16, 2026)", None)
    data = json.load(open(members_json))
    members = data.get("members") if isinstance(data, dict) else data
    if members is None:  # dict keyed by chamber
        members = [m for v in data.values() if isinstance(v, list) for m in v]
    added = 0
    for m in members:
        pid, st = m["id"], m.get("state")
        if not st or not m.get('name'):
            continue  # uncalled race: nothing to record yet
        insert_missing(con, "person", {"id": pid, "name": m["name"], "source_id": SOURCE}, ("id",))
        if m.get("status") == "holdover":
            continue  # their current Senate term already spans the 120th
        if m["chamber"] == "senate":
            body, office, jur, dist, end = "us-senate", "Senator", state_id(st), None, "2033-01-03"
        else:
            dist = m.get("district")
            body, office, end = "us-house", TERRITORY_OFFICE.get(st, "Representative"), "2029-01-03"
            jur = _cd(con, st, dist) if dist is not None else state_id(st)
        term_id = upsert_term(con, {"person_id": pid, "body_id": body, "office": office, "jurisdiction_id": jur,
                                    "district": None if dist is None else str(dist), "party": m.get("party"),
                                    "start_date": "2027-01-03", "end_date": end, "status": "elect", "source_id": SOURCE})
        insert_missing(con, "term_congress", {"term_id": term_id, "congress": 120}, ("term_id", "congress"))
        added += 1
    return added
