"""120th Congress (seated Jan 3, 2027) roster from Alex's congress-watch project: members-elect and holdovers."""
import json
from .geo import state_id
from .congress_legislators import _cd, TERRITORY_OFFICE


def load(con, members_json):
    con.execute("INSERT OR REPLACE INTO source VALUES ('congress-watch','congress-watch members.json (2026 results, AP-matched as of Nov 16, 2026)',NULL,NULL,datetime('now'))")
    data = json.load(open(members_json))
    members = data.get("members") if isinstance(data, dict) else data
    if members is None:  # dict keyed by chamber
        members = [m for v in data.values() if isinstance(v, list) for m in v]
    added = 0
    for m in members:
        pid, st = m["id"], m.get("state")
        if not st or not m.get('name'):
            continue  # uncalled race: nothing to record yet
        exists = con.execute("SELECT 1 FROM person WHERE id=?", (pid,)).fetchone()
        if not exists:
            con.execute("INSERT INTO person (id,name,source_id) VALUES (?,?, 'congress-watch')", (pid, m["name"]))
        if m.get("status") == "holdover":
            continue  # their current Senate term already spans the 120th
        if m["chamber"] == "senate":
            body, office, jur, dist, end = "us-senate", "Senator", state_id(st), None, "2033-01-03"
        else:
            dist = m.get("district")
            body, office, end = "us-house", TERRITORY_OFFICE.get(st, "Representative"), "2029-01-03"
            jur = _cd(con, st, dist) if dist is not None else state_id(st)
        cur = con.execute("""INSERT INTO term (person_id,body_id,office,jurisdiction_id,district,party,start_date,end_date,status,source_id)
                             VALUES (?,?,?,?,?,?, '2027-01-03', ?, 'elect', 'congress-watch')""",
                          (pid, body, office, jur, None if dist is None else str(dist), m.get("party"), end))
        con.execute("INSERT OR IGNORE INTO term_congress VALUES (?,120)", (cur.lastrowid,))
        added += 1
    return added
