"""120th Congress (seated Jan 3, 2027) roster from the congress-watch project: members-elect and holdovers."""
import json
import re

from ..db import add_identifier, add_source, insert_missing, person_for, upsert_term
from .geo import state_id
from .congress_legislators import _cd, TERRITORY_OFFICE

SOURCE = "congress-watch"
CONVENES = "2027-01-03"
BIOGUIDE = re.compile(r"[A-Z]\d{6}")
# The roster gives a party as a letter; the legislator files, which write the sitting members' terms, spell it out.
PARTY = {"D": "Democrat", "R": "Republican", "I": "Independent"}


def _sitting_member(con, name, st):
    """Returns the one sitting member of Congress from this state with this name, or None."""
    rows = con.execute("""SELECT DISTINCT pe.id FROM person pe JOIN term te ON te.person_id = pe.id
                          WHERE te.status = 'current' AND te.body_id IN ('us-house', 'us-senate')
                            AND te.jurisdiction_id LIKE %s AND lower(pe.name) = lower(%s)""",
                       (state_id(st) + "%", name)).fetchall()
    return rows[0][0] if len(rows) == 1 else None


def _person(con, m):
    """Returns the person a roster entry is about, creating one only for someone new to Congress."""
    rid = m["id"]
    if BIOGUIDE.fullmatch(rid):
        pid = person_for(con, "bioguide", rid) or rid
    else:
        pid = person_for(con, SOURCE, rid) or _sitting_member(con, m["name"], m["state"]) or rid
    insert_missing(con, "person", {"id": pid, "name": m["name"], "source_id": SOURCE}, ("id",))
    if not BIOGUIDE.fullmatch(rid):
        add_identifier(con, SOURCE, rid, pid, SOURCE)
    return pid


def load(con, members_json, today):
    """Load the roster. Terms are written only while `today` (ISO date) is before the Congress convenes;
    after that the legislator files own them."""
    add_source(con, SOURCE, "congress-watch members.json (2026 results, AP-matched as of Nov 16, 2026)", None)
    data = json.load(open(members_json))
    members = data.get("members") if isinstance(data, dict) else data
    if members is None:  # dict keyed by chamber
        members = [m for v in data.values() if isinstance(v, list) for m in v]
    added = 0
    for m in members:
        st = m.get("state")
        if not st or not m.get('name'):
            continue  # uncalled race: nothing to record yet
        pid = _person(con, m)
        if m.get("status") == "holdover" or today >= CONVENES:
            continue  # a holdover's current Senate term already spans the 120th
        if m["chamber"] == "senate":
            body, office, jur, dist, end = "us-senate", "Senator", state_id(st), None, "2033-01-03"
        else:
            dist = m.get("district")
            body, office, end = "us-house", TERRITORY_OFFICE.get(st, "Representative"), "2029-01-03"
            jur = _cd(con, st, dist) if dist is not None else state_id(st)
        if m["party"] not in PARTY:
            raise ValueError(f"{m['id']}: party {m['party']!r} is not one this loader knows")
        term_id = upsert_term(con, {"person_id": pid, "body_id": body, "office": office, "jurisdiction_id": jur,
                                    "district": None if dist is None else str(dist), "party": PARTY[m["party"]],
                                    "start_date": CONVENES, "end_date": end, "status": "elect", "source_id": SOURCE})
        insert_missing(con, "term_congress", {"term_id": term_id, "congress": 120}, ("term_id", "congress"))
        added += 1
    return added
