"""Territorial legislatures not covered by Open States (members still to be sourced)."""
from .geo import state_id

BODIES = [  # (id, territory, name, classification, seats)
    ("gu-legislature", "GU", "Legislature of Guam", "unicameral", 15),
    ("vi-legislature", "VI", "Legislature of the Virgin Islands", "unicameral", 15),
    ("as-upper", "AS", "American Samoa Senate", "upper", 18),
    ("as-lower", "AS", "American Samoa House of Representatives", "lower", 21),
    ("mp-upper", "MP", "Northern Mariana Islands Senate", "upper", 9),
    ("mp-lower", "MP", "Northern Mariana Islands House of Representatives", "lower", 20),
]


def load(con):
    for bid, t, name, cls, seats in BODIES:
        con.execute("INSERT OR REPLACE INTO body (id,jurisdiction_id,branch,name,classification,seats,source_id) VALUES (?,?,?,?,?,?, 'sbm-editorial')",
                    (bid, state_id(t), "legislative", name, cls, seats))
    for t in ("GU", "VI", "AS", "MP"):
        con.execute("INSERT OR IGNORE INTO body (id,jurisdiction_id,branch,name,classification,source_id) VALUES (?,?,?,?,?, 'sbm-editorial')",
                    (f"{t.lower()}-executive", state_id(t), "executive", f"Office of the Governor ({t})", "executive"))
    return len(BODIES)
