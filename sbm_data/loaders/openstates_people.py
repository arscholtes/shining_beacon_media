"""State legislators, statewide executives, mayors (50 states + DC + PR), current and retired.
Source: github.com/openstates/people (CC0)."""
import glob, os, yaml

from ..db import CONTACT_KEY, SEAT_KEY, SOCIAL_KEY, add_identifier, add_source, insert_missing, keep_only, unlisted, upsert, upsert_term
from .geo import state_id, US

SOURCE = "openstates"

OFFICE = {"upper": "State Senator", "lower": "State Representative", "legislature": "Legislator", "governor": "Governor",
          "lt_governor": "Lieutenant Governor", "attorney general": "Attorney General", "secretary of state": "Secretary of State",
          "chief election officer": "Chief Election Officer", "treasurer": "Treasurer", "auditor": "Auditor", "mayor": "Mayor"}
PLATFORMS = {"twitter": "x", "facebook": "facebook", "instagram": "instagram", "youtube": "youtube", "bluesky": "bluesky", "mastodon": "mastodon", "tiktok": "tiktok"}
UPPER_NAME = {"ne": None, "dc": None}


def _place_jur(con, st, ocd_jur):
    # ocd-jurisdiction/country:us/state:in/place:carmel/government -> ocd-division/.../place:carmel
    div = ocd_jur.replace("ocd-jurisdiction", "ocd-division").rsplit("/government", 1)[0]
    name = div.rsplit(":", 1)[-1].replace("_", " ").title()
    insert_missing(con, "jurisdiction", {"id": div, "name": name, "type": "place", "parent_id": state_id(st.upper()),
                                         "abbr": st.upper(), "source_id": SOURCE}, ("id",))
    return div


def _body(con, bid, jurisdiction, branch, name, classification):
    insert_missing(con, "body", {"id": bid, "jurisdiction_id": jurisdiction, "branch": branch, "name": name,
                                 "classification": classification, "source_id": SOURCE}, ("id",))


def _bodies(con, st):
    S, sj = st.upper(), state_id(st.upper())
    nm = con.execute("SELECT name FROM jurisdiction WHERE id = %s", (sj,)).fetchone()[0]
    if st in ("ne", "dc"):
        _body(con, f"{st}-legislature", sj, "legislative", "Council of the District of Columbia" if st == "dc" else "Nebraska Legislature", "unicameral")
    else:
        _body(con, f"{st}-upper", sj, "legislative", f"{nm} Senate", "upper")
        _body(con, f"{st}-lower", sj, "legislative", f"{nm} House" if st != "pr" else "Cámara de Representantes de Puerto Rico", "lower")
    _body(con, f"{st}-executive", sj, "executive", f"{nm} executive branch", "executive")


def _district_jur(con, st, typ, district):
    if not district or typ not in ("upper", "lower", "legislature"):
        return state_id(st.upper())
    code = {"upper": "sldu", "lower": "sldl", "legislature": "sldu"}[typ]
    jid = f"{state_id(st.upper())}/{code}:{str(district).lower().replace(' ', '_')}"
    jt = "state_upper_district" if code == "sldu" else "state_lower_district"
    insert_missing(con, "jurisdiction", {"id": jid, "name": f"{st.upper()} {'Senate' if code=='sldu' else 'House'} District {district}",
                                         "type": jt, "parent_id": state_id(st.upper()), "abbr": st.upper(), "source_id": SOURCE}, ("id",))
    return jid


def load(con, repo, today):
    """Load the dataset at `repo`. `today` (ISO date) decides which roles are current."""
    add_source(con, SOURCE, "openstates/people", "https://github.com/openstates/people", "CC0")
    c = {"people": 0, "terms": 0, "social": 0, "committees": 0, "places": 0}
    people, term_ids, contacts, accounts, seats = set(), [], set(), set(), set()
    for sdir in sorted(glob.glob(f"{repo}/data/*/")):
        st = os.path.basename(sdir.rstrip("/"))
        if st == "us":
            continue
        _bodies(con, st)
        muni = f"{sdir}municipalities.yml"
        if os.path.exists(muni):
            for m in yaml.safe_load(open(muni)) or []:
                div = _place_jur(con, st, m["id"])
                _body(con, m["id"], div, "executive", f"City of {m['name']}", "municipal")
                c["places"] += 1
        for sub, current in (("legislature", True), ("executive", True), ("municipalities", True), ("retired", False)):
            for f in glob.glob(f"{sdir}{sub}/*.yml"):
                p = yaml.safe_load(open(f))
                pid = p["id"]
                wiki = next((s["url"] for s in p.get("sources", []) if "wikipedia.org" in s.get("url", "")), None)
                bp = next((s["url"] for s in p.get("sources", []) if "ballotpedia.org" in s.get("url", "")), None)
                upsert(con, "person", {"id": pid, "name": p["name"], "given_name": p.get("given_name"), "family_name": p.get("family_name"),
                                       "birth_date": str(p.get("birth_date") or "") or None, "death_date": str(p.get("death_date") or "") or None,
                                       "gender": p.get("gender"), "wikipedia": wiki, "ballotpedia": bp,
                                       "source_id": SOURCE}, ("id",))
                add_identifier(con, "openstates", pid, pid, SOURCE)
                people.add(pid)
                c["people"] += 1
                party = (p.get("party") or [{}])[-1].get("name")
                for r in p.get("roles", []):
                    typ = r.get("type")
                    if typ in ("upper", "lower", "legislature"):
                        body = f"{st}-legislature" if typ == "legislature" else f"{st}-{typ}"
                    elif typ == "mayor" or "/place:" in r.get("jurisdiction", ""):
                        body = r["jurisdiction"]
                        _body(con, body, _place_jur(con, st, body), "executive", "City government", "municipal")
                    else:
                        body = f"{st}-executive"
                    end = str(r.get("end_date") or "") or None
                    status = "served" if (not current or (end and end < today)) else "current"
                    jur = _place_jur(con, st, r["jurisdiction"]) if "/place:" in r.get("jurisdiction", "") else _district_jur(con, st, typ, r.get("district"))
                    term_ids.append(upsert_term(con, {"person_id": pid, "body_id": body, "office": OFFICE.get(typ, (typ or "Official").title()),
                                                   "jurisdiction_id": jur, "district": None if r.get("district") is None else str(r["district"]), "party": party,
                                                   "start_date": str(r.get("start_date") or "") or None, "end_date": end, "status": status,
                                                   "source_id": SOURCE}))
                    c["terms"] += 1
                for o in p.get("offices", []) or []:
                    for kind in ("voice", "email", "address"):
                        if o.get(kind):
                            row = {"person_id": pid, "kind": "phone" if kind == "voice" else kind,
                                   "value": o[kind], "note": o.get("classification")}
                            upsert(con, "contact", {**row, "source_id": SOURCE}, CONTACT_KEY)
                            contacts.add(tuple(row.values()))
                if p.get("email"):
                    upsert(con, "contact", {"person_id": pid, "kind": "email", "value": p["email"], "note": None, "source_id": SOURCE}, CONTACT_KEY)
                    contacts.add((pid, "email", p["email"], None))
                for key, plat in PLATFORMS.items():
                    h = (p.get("ids") or {}).get(key)
                    if h:
                        insert_missing(con, "social_account", {"person_id": pid, "platform": plat, "handle": str(h), "kind": "official",
                                                               "source_id": SOURCE}, SOCIAL_KEY)
                        accounts.add((pid, plat, str(h)))
                        c["social"] += 1
        for f in glob.glob(f"{sdir}committees/*.yml"):
            cm = yaml.safe_load(open(f))
            ch = cm.get("chamber")
            body = f"{st}-legislature" if ch == "legislature" or st in ("ne", "dc") else f"{st}-{ch}"
            if not con.execute("SELECT 1 FROM body WHERE id = %s", (body,)).fetchone():
                body = None
            upsert(con, "committee", {"id": cm["id"], "body_id": body, "parent_id": cm.get("parent"), "name": cm["name"],
                                      "classification": cm.get("classification"), "url": (cm.get("links") or [{}])[0].get("url"),
                                      "source_id": SOURCE}, ("id",))
            for mem in cm.get("members", []) or []:
                if mem.get("person_id") and con.execute("SELECT 1 FROM person WHERE id = %s", (mem["person_id"],)).fetchone():
                    upsert(con, "committee_membership", {"committee_id": cm["id"], "person_id": mem["person_id"], "role": mem.get("role")},
                           SEAT_KEY)
                    seats.add((cm["id"], mem["person_id"]))
            c["committees"] += 1
    keep_only(con, SOURCE, term_ids, contacts, accounts, seats)
    c["unlisted"] = unlisted(con, SOURCE, people)
    return c
