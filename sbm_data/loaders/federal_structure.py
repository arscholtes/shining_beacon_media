"""Hand-maintained structure of the federal government: Congresses, chambers, departments, courts."""
from datetime import date
from ..db import TERM_KEY, add_source, insert_missing, upsert
from .geo import US, state_id, STATES

def congresses(con):
    for n in range(1, 121):
        y = 1789 + 2 * (n - 1)
        if n <= 72:
            s, e = date(y, 3, 4), date(y + 2, 3, 3)
        elif n == 73:
            s, e = date(1933, 3, 4), date(1935, 1, 3)
        else:
            s, e = date(y, 1, 3), date(y + 2, 1, 3)
        upsert(con, "congress", {"number": n, "start_date": s.isoformat(), "end_date": e.isoformat()}, ("number",))

DEPARTMENTS = [  # 15 executive departments, in order of succession
    ("dos","Department of State"),("treasury","Department of the Treasury"),("dod","Department of Defense"),
    ("doj","Department of Justice"),("doi","Department of the Interior"),("usda","Department of Agriculture"),
    ("doc","Department of Commerce"),("dol","Department of Labor"),("hhs","Department of Health and Human Services"),
    ("hud","Department of Housing and Urban Development"),("dot","Department of Transportation"),("doe","Department of Energy"),
    ("ed","Department of Education"),("va","Department of Veterans Affairs"),("dhs","Department of Homeland Security"),
]

CIRCUITS = {
    "ca1": ("1st", ["ME","MA","NH","RI","PR"]), "ca2": ("2nd", ["CT","NY","VT"]), "ca3": ("3rd", ["DE","NJ","PA","VI"]),
    "ca4": ("4th", ["MD","NC","SC","VA","WV"]), "ca5": ("5th", ["LA","MS","TX"]), "ca6": ("6th", ["KY","MI","OH","TN"]),
    "ca7": ("7th", ["IL","IN","WI"]), "ca8": ("8th", ["AR","IA","MN","MO","NE","ND","SD"]),
    "ca9": ("9th", ["AK","AZ","CA","HI","ID","MT","NV","OR","WA","GU","MP"]), "ca10": ("10th", ["CO","KS","NM","OK","UT","WY"]),
    "ca11": ("11th", ["AL","FL","GA"]), "cadc": ("D.C.", ["DC"]),
}
# District courts: state -> list of district prefixes ('' = whole state). GU, VI, MP are territorial courts.
DISTRICTS = {
    "AL":["N","M","S"],"AK":[""],"AZ":[""],"AR":["E","W"],"CA":["N","E","C","S"],"CO":[""],"CT":[""],"DE":[""],"DC":[""],
    "FL":["N","M","S"],"GA":["N","M","S"],"HI":[""],"ID":[""],"IL":["N","C","S"],"IN":["N","S"],"IA":["N","S"],"KS":[""],
    "KY":["E","W"],"LA":["E","M","W"],"ME":[""],"MD":[""],"MA":[""],"MI":["E","W"],"MN":[""],"MS":["N","S"],"MO":["E","W"],
    "MT":[""],"NE":[""],"NV":[""],"NH":[""],"NJ":[""],"NM":[""],"NY":["N","S","E","W"],"NC":["E","M","W"],"ND":[""],
    "OH":["N","S"],"OK":["N","E","W"],"OR":[""],"PA":["E","M","W"],"RI":[""],"SC":[""],"SD":[""],"TN":["E","M","W"],
    "TX":["N","S","E","W"],"UT":[""],"VT":[""],"VA":["E","W"],"WA":["E","W"],"WV":["N","S"],"WI":["E","W"],"WY":[""],
    "PR":[""],"GU":[""],"VI":[""],"MP":[""],
}
DIR = {"N":"Northern","S":"Southern","E":"Eastern","W":"Western","M":"Middle","C":"Central","":""}
NAMES = {a: n for a, _, n, _ in STATES}

# Supreme Court as of mid-2026 (verify before publishing): (id, name, role, appointed_by, start)
JUSTICES = [
    ("scotus-roberts","John G. Roberts Jr.","Chief Justice","George W. Bush","2005-09-29"),
    ("scotus-thomas","Clarence Thomas","Associate Justice","George H. W. Bush","1991-10-23"),
    ("scotus-alito","Samuel A. Alito Jr.","Associate Justice","George W. Bush","2006-01-31"),
    ("scotus-sotomayor","Sonia Sotomayor","Associate Justice","Barack Obama","2009-08-08"),
    ("scotus-kagan","Elena Kagan","Associate Justice","Barack Obama","2010-08-07"),
    ("scotus-gorsuch","Neil M. Gorsuch","Associate Justice","Donald J. Trump","2017-04-10"),
    ("scotus-kavanaugh","Brett M. Kavanaugh","Associate Justice","Donald J. Trump","2018-10-06"),
    ("scotus-barrett","Amy Coney Barrett","Associate Justice","Donald J. Trump","2020-10-27"),
    ("scotus-jackson","Ketanji Brown Jackson","Associate Justice","Joseph R. Biden","2022-06-30"),
]

def _body(con, bid, jurisdiction, branch, name, classification, seats, parent):
    upsert(con, "body", {"id": bid, "jurisdiction_id": jurisdiction, "branch": branch, "name": name,
                         "classification": classification, "seats": seats, "parent_body_id": parent,
                         "source_id": "sbm-editorial"}, ("id",))


def _covers(con, court, st):
    insert_missing(con, "court_coverage", {"body_id": court, "jurisdiction_id": state_id(st)}, ("body_id", "jurisdiction_id"))


def load(con):
    add_source(con, "sbm-editorial", "Shining Beacon Media editorial reference tables", None)
    congresses(con)
    _body(con, "us-house", US, "legislative", "U.S. House of Representatives", "lower", 435, None)
    _body(con, "us-senate", US, "legislative", "U.S. Senate", "upper", 100, None)
    _body(con, "us-president", US, "executive", "President of the United States", "executive", 1, None)
    _body(con, "us-vice-president", US, "executive", "Vice President of the United States", "executive", 1, None)
    _body(con, "us-cabinet", US, "executive", "The Cabinet", "cabinet", None, None)
    for i, n in DEPARTMENTS:
        _body(con, f"us-{i}", US, "executive", n, "department", 1, "us-cabinet")
    _body(con, "scotus", US, "judicial", "Supreme Court of the United States", "supreme", 9, None)
    _body(con, "cafc", US, "judicial", "U.S. Court of Appeals for the Federal Circuit", "appeals", None, "scotus")
    for cid, (label, states) in CIRCUITS.items():
        name = "U.S. Court of Appeals for the D.C. Circuit" if cid == "cadc" else f"U.S. Court of Appeals for the {label} Circuit"
        _body(con, cid, US, "judicial", name, "appeals", None, "scotus")
        for st in states:
            _covers(con, cid, st)
    circuit_of = {st: cid for cid, (_, sts) in CIRCUITS.items() for st in sts}
    nd = 0
    for st, ds in DISTRICTS.items():
        for d in ds:
            terr = st in ("GU", "VI", "MP")
            cid = f"{d.lower()}d{st.lower()}" if d else f"d{st.lower()}"
            nm = (f"District Court of {'the ' if st=='VI' else ''}{NAMES[st]}" if terr else
                  f"U.S. District Court for the {DIR[d] + ' District of ' if d else 'District of '}{NAMES[st]}")
            _body(con, cid, state_id(st), "judicial", nm, "territorial" if terr else "district", None, circuit_of[st])
            _covers(con, cid, st)
            nd += 1
    for pid, name, role, by, start in JUSTICES:
        upsert(con, "person", {"id": pid, "name": name, "source_id": "sbm-editorial"}, ("id",))
        upsert(con, "term", {"person_id": pid, "body_id": "scotus", "office": role, "jurisdiction_id": US, "start_date": start,
                             "status": "current", "appointed_by": by, "source_id": "sbm-editorial"}, TERM_KEY)
    return nd
