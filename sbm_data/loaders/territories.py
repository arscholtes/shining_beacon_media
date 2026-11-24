"""Territorial legislatures not covered by Open States (members still to be sourced)."""
from ..db import insert_missing, upsert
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
        upsert(con, "body", {"id": bid, "jurisdiction_id": state_id(t), "branch": "legislative", "name": name,
                             "classification": cls, "seats": seats, "source_id": "sbm-editorial"}, ("id",))
    for t in ("GU", "VI", "AS", "MP"):
        insert_missing(con, "body", {"id": f"{t.lower()}-executive", "jurisdiction_id": state_id(t), "branch": "executive",
                                     "name": f"Office of the Governor ({t})", "classification": "executive",
                                     "source_id": "sbm-editorial"}, ("id",))
    return len(BODIES)
