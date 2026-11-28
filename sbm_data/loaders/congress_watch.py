"""120th Congress (seated Jan 3, 2027) roster from the congress-watch project: members-elect and holdovers."""
import json
import re

from .. import db
from ..db import add_identifier, add_source, insert_missing, person_for, upsert_term
from .geo import state_id
from .congress_legislators import _cd, TERRITORY_OFFICE

SOURCE = "congress-watch"
CONVENES = "2027-01-03"
BIOGUIDE = re.compile(r"[A-Z]\d{6}")
# The roster gives a party as a letter; the legislator files, which write the sitting members' terms, spell it out.
PARTY = {"D": "Democrat", "R": "Republican", "I": "Independent"}
# Open States' words for a party the legislator files call "Democrat". A fusion ticket's label joins its parties with "/".
PARTY_WORDS = {"Democratic": "Democrat", "Democratic-Farmer-Labor": "Democrat"}
NO_PARTY = {None, "", "Nonpartisan"}


def _sitting_member(con, name, st):
    """Returns the one sitting member of Congress from this state with this name, or None."""
    rows = con.execute("""SELECT DISTINCT pe.id FROM person pe JOIN term te ON te.person_id = pe.id
                          WHERE te.status = 'current' AND te.body_id IN ('us-house', 'us-senate')
                            AND te.jurisdiction_id LIKE %s AND lower(pe.name) = lower(%s)""",
                       (state_id(st) + "%", name)).fetchall()
    return rows[0][0] if len(rows) == 1 else None


def _parties(label):
    """Returns the set of parties a term's party label names, in the legislator files' words; empty when it names none."""
    return set() if label in NO_PARTY else {PARTY_WORDS.get(p, p) for p in label.split("/")}


def _held_office(con, name, st, party):
    """Returns the one person with this name, not made by this roster, who has held office in this state under `party` or
    under no party at all, or None."""
    # The roster's own elect terms are not offices held: counted, a stored match would vouch for itself.
    rows = con.execute("""SELECT pe.id, te.party FROM person pe JOIN term te ON te.person_id = pe.id
                          WHERE te.jurisdiction_id LIKE %s AND lower(pe.name) = lower(%s)
                            AND pe.source_id IS DISTINCT FROM %s AND te.source_id IS DISTINCT FROM %s""",
                       (state_id(st) + "%", name, SOURCE, SOURCE)).fetchall()
    parties = {}
    for pid, label in rows:
        parties.setdefault(pid, set()).update(_parties(label))
    fits = [pid for pid, named in parties.items() if not named or party in named]
    return fits[0] if len(fits) == 1 else None


def _remove_terms(con, ids):
    """Removes these terms and the rows that link them to a Congress."""
    db.changed["term_congress"] += con.execute("DELETE FROM term_congress WHERE term_id = ANY(%s)", (ids,)).rowcount
    db.changed["term"] += con.execute("DELETE FROM term WHERE id = ANY(%s)", (ids,)).rowcount


def _move(con, rid, was, pid):
    """Points the roster's id from `was` to `pid`. A row the roster made under its own id is removed with its elect terms; a
    person a source gave us keeps their row, and load removes the elect term it no longer writes for them."""
    db.changed["person_identifier"] += con.execute("UPDATE person_identifier SET person_id = %s WHERE scheme = %s AND value = %s",
                                                   (pid, SOURCE, rid)).rowcount
    if was == rid:
        _remove_terms(con, [r[0] for r in con.execute("SELECT id FROM term WHERE person_id = %s AND source_id = %s AND status = 'elect'",
                                                      (rid, SOURCE))])
        db.changed["person"] += con.execute("DELETE FROM person WHERE id = %s", (rid,)).rowcount


def _at_large(con, st):
    """Returns whether the state's sitting House member holds district 0, the legislator files' number for an at-large seat."""
    return con.execute("SELECT 1 FROM term WHERE status = 'current' AND body_id = 'us-house' AND jurisdiction_id = %s",
                       (f"{state_id(st)}/cd:0",)).fetchone() is not None


def _special_election(con, pid, st):
    """Returns whether this person's Senate win was a special election, which the legislator files seat with the seat's own dates."""
    seated = con.execute("SELECT person_id, end_date FROM term WHERE status = 'current' AND body_id = 'us-senate' AND jurisdiction_id = %s",
                         (state_id(st),)).fetchall()
    own = [end for person, end in seated if person == pid]
    if own:
        return own[0] != CONVENES  # they won a special for the seat they hold, which ends on another date
    return any(end < CONVENES for _, end in seated)  # an appointee leaves before the Congress convenes, when the special's winner is sworn in


def _person(con, m, today):
    """Returns the person a roster entry is about, creating one only for someone we do not already hold."""
    rid = m["id"]
    was = None
    if BIOGUIDE.fullmatch(rid):
        pid = person_for(con, "bioguide", rid) or rid
    else:
        pid = was = person_for(con, SOURCE, rid)
        if was is None or today < CONVENES:  # until the Congress convenes, every load reads the match from the sources again
            pid = _sitting_member(con, m["name"], m["state"]) or _held_office(con, m["name"], m["state"], PARTY[m["party"]]) or rid
    insert_missing(con, "person", {"id": pid, "name": m["name"], "source_id": SOURCE}, ("id",))
    if was not in (None, pid):
        _move(con, rid, was, pid)  # a person a source has given us since, or a row of the roster's own when a match no longer holds
    if not BIOGUIDE.fullmatch(rid):
        add_identifier(con, SOURCE, rid, pid, SOURCE)
    return pid


def load(con, members_json, today):
    """Load the roster. While `today` (ISO date) is before the Congress convenes, elect terms are written and the ones
    the roster no longer gives are removed; after that the legislator files own them."""
    add_source(con, SOURCE, "congress-watch members.json (2026 results, AP-matched as of Nov 16, 2026)", None)
    data = json.load(open(members_json))
    members = data.get("members") if isinstance(data, dict) else data
    if members is None:  # dict keyed by chamber
        members = [m for v in data.values() if isinstance(v, list) for m in v]
    added = 0
    written = []
    for m in members:
        st = m.get("state")
        if not st or not m.get('name'):
            continue  # uncalled race: nothing to record yet
        if m["party"] not in PARTY:
            raise ValueError(f"{m['id']}: party {m['party']!r} is not one this loader knows")
        pid = _person(con, m, today)
        if m.get("status") == "holdover" or today >= CONVENES:
            continue  # a holdover's current Senate term already spans the 120th
        if m["chamber"] == "senate":
            if _special_election(con, pid, st):
                continue  # the roster gives a special's winner a six-year term starting Jan. 3, which they do not hold
            body, office, jur, dist, end = "us-senate", "Senator", state_id(st), None, "2033-01-03"
        else:
            dist = m.get("district")
            if dist == 1 and _at_large(con, st):
                dist = 0  # the legislator files number an at-large seat 0, and the Jan. 3 handover matches by seat
            body, office, end = "us-house", TERRITORY_OFFICE.get(st, "Representative"), "2029-01-03"
            jur = _cd(con, st, dist) if dist is not None else state_id(st)
        term_id = upsert_term(con, {"person_id": pid, "body_id": body, "office": office, "jurisdiction_id": jur,
                                    "district": None if dist is None else str(dist), "party": PARTY[m["party"]],
                                    "start_date": CONVENES, "end_date": end, "status": "elect", "source_id": SOURCE})
        insert_missing(con, "term_congress", {"term_id": term_id, "congress": 120}, ("term_id", "congress"))
        written.append(term_id)
        added += 1
    if today < CONVENES:
        # Before the Congress convenes the roster names every member-elect, so an elect term it no longer gives is gone.
        gone = [r[0] for r in con.execute("SELECT id FROM term WHERE source_id = %s AND status = 'elect' AND NOT (id = ANY(%s))",
                                          (SOURCE, written))]
        if gone:
            _remove_terms(con, gone)
    return added
