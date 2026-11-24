"""State legislators, statewide executives, mayors (50 states + DC + PR), current and retired.
Source: github.com/openstates/people (CC0)."""
import glob, os, yaml
from .geo import state_id, US

OFFICE = {"upper": "State Senator", "lower": "State Representative", "legislature": "Legislator", "governor": "Governor",
          "lt_governor": "Lieutenant Governor", "attorney general": "Attorney General", "secretary of state": "Secretary of State",
          "chief election officer": "Chief Election Officer", "treasurer": "Treasurer", "auditor": "Auditor", "mayor": "Mayor"}
PLATFORMS = {"twitter": "x", "facebook": "facebook", "instagram": "instagram", "youtube": "youtube", "bluesky": "bluesky", "mastodon": "mastodon", "tiktok": "tiktok"}
UPPER_NAME = {"ne": None, "dc": None}


def _place_jur(con, st, ocd_jur):
    # ocd-jurisdiction/country:us/state:in/place:carmel/government -> ocd-division/.../place:carmel
    div = ocd_jur.replace("ocd-jurisdiction", "ocd-division").rsplit("/government", 1)[0]
    name = div.rsplit(":", 1)[-1].replace("_", " ").title()
    con.execute("INSERT OR IGNORE INTO jurisdiction (id,name,type,parent_id,abbr,source_id) VALUES (?,?,?,?,?, 'openstates')",
                (div, name, "place", state_id(st.upper()), st.upper()))
    return div


def _bodies(con, st):
    S, sj = st.upper(), state_id(st.upper())
    nm = con.execute("SELECT name FROM jurisdiction WHERE id=?", (sj,)).fetchone()[0]
    B = "INSERT OR IGNORE INTO body (id,jurisdiction_id,branch,name,classification,source_id) VALUES (?,?,?,?,?, 'openstates')"
    if st in ("ne", "dc"):
        con.execute(B, (f"{st}-legislature", sj, "legislative", "Council of the District of Columbia" if st == "dc" else "Nebraska Legislature", "unicameral"))
    else:
        con.execute(B, (f"{st}-upper", sj, "legislative", f"{nm} Senate", "upper"))
        con.execute(B, (f"{st}-lower", sj, "legislative", f"{nm} House" if st != "pr" else "Cámara de Representantes de Puerto Rico", "lower"))
    con.execute(B, (f"{st}-executive", sj, "executive", f"{nm} executive branch", "executive"))


def _district_jur(con, st, typ, district):
    if not district or typ not in ("upper", "lower", "legislature"):
        return state_id(st.upper())
    code = {"upper": "sldu", "lower": "sldl", "legislature": "sldu"}[typ]
    jid = f"{state_id(st.upper())}/{code}:{str(district).lower().replace(' ', '_')}"
    jt = "state_upper_district" if code == "sldu" else "state_lower_district"
    con.execute("INSERT OR IGNORE INTO jurisdiction (id,name,type,parent_id,abbr,source_id) VALUES (?,?,?,?,?, 'openstates')",
                (jid, f"{st.upper()} {'Senate' if code=='sldu' else 'House'} District {district}", jt, state_id(st.upper()), st.upper()))
    return jid


def load(con, repo):
    con.execute("INSERT OR REPLACE INTO source VALUES ('openstates','openstates/people','https://github.com/openstates/people','CC0',datetime('now'))")
    c = {"people": 0, "terms": 0, "social": 0, "committees": 0, "places": 0}
    for sdir in sorted(glob.glob(f"{repo}/data/*/")):
        st = os.path.basename(sdir.rstrip("/"))
        if st == "us":
            continue
        _bodies(con, st)
        muni = f"{sdir}municipalities.yml"
        if os.path.exists(muni):
            for m in yaml.safe_load(open(muni)) or []:
                div = _place_jur(con, st, m["id"])
                con.execute("INSERT OR IGNORE INTO body (id,jurisdiction_id,branch,name,classification,source_id) VALUES (?,?,?,?,?, 'openstates')",
                            (m["id"], div, "executive", f"City of {m['name']}", "municipal"))
                c["places"] += 1
        for sub, current in (("legislature", True), ("executive", True), ("municipalities", True), ("retired", False)):
            for f in glob.glob(f"{sdir}{sub}/*.yml"):
                p = yaml.safe_load(open(f))
                pid = p["id"]
                wiki = next((s["url"] for s in p.get("sources", []) if "wikipedia.org" in s.get("url", "")), None)
                bp = next((s["url"] for s in p.get("sources", []) if "ballotpedia.org" in s.get("url", "")), None)
                con.execute("""INSERT OR REPLACE INTO person (id,name,given_name,family_name,birth_date,death_date,gender,image_url,openstates,wikipedia,ballotpedia,source_id)
                               VALUES (?,?,?,?,?,?,?,?,?,?,?, 'openstates')""",
                            (pid, p["name"], p.get("given_name"), p.get("family_name"), str(p.get("birth_date") or "") or None,
                             str(p.get("death_date") or "") or None, p.get("gender"), None, pid, wiki, bp))
                c["people"] += 1
                party = (p.get("party") or [{}])[-1].get("name")
                for r in p.get("roles", []):
                    typ = r.get("type")
                    if typ in ("upper", "lower", "legislature"):
                        body = f"{st}-legislature" if typ == "legislature" else f"{st}-{typ}"
                    elif typ == "mayor" or "/place:" in r.get("jurisdiction", ""):
                        body = r["jurisdiction"]
                        _place_jur(con, st, body)
                        con.execute("INSERT OR IGNORE INTO body (id,jurisdiction_id,branch,name,classification,source_id) VALUES (?,?,?,?,?, 'openstates')",
                                    (body, _place_jur(con, st, body), "executive", "City government", "municipal"))
                    else:
                        body = f"{st}-executive"
                    end = str(r.get("end_date") or "") or None
                    status = "served" if (not current or (end and end < "2026-11-23")) else "current"
                    jur = _place_jur(con, st, r["jurisdiction"]) if "/place:" in r.get("jurisdiction", "") else _district_jur(con, st, typ, r.get("district"))
                    con.execute("""INSERT INTO term (person_id,body_id,office,jurisdiction_id,district,party,start_date,end_date,status,source_id)
                                   VALUES (?,?,?,?,?,?,?,?,?, 'openstates')""",
                                (pid, body, OFFICE.get(typ, (typ or "Official").title()), jur, r.get("district"), party,
                                 str(r.get("start_date") or "") or None, end, status))
                    c["terms"] += 1
                for o in p.get("offices", []) or []:
                    for kind in ("voice", "email", "address"):
                        if o.get(kind):
                            con.execute("INSERT INTO contact VALUES (?,?,?,?)", (pid, "phone" if kind == "voice" else kind, o[kind], o.get("classification")))
                if p.get("email"):
                    con.execute("INSERT INTO contact VALUES (?,?,?,NULL)", (pid, "email", p["email"]))
                for key, plat in PLATFORMS.items():
                    h = (p.get("ids") or {}).get(key)
                    if h:
                        con.execute("INSERT OR IGNORE INTO social_account (person_id,platform,handle,kind,source_id) VALUES (?,?,?, 'official','openstates')", (pid, plat, str(h)))
                        c["social"] += 1
        for f in glob.glob(f"{sdir}committees/*.yml"):
            cm = yaml.safe_load(open(f))
            ch = cm.get("chamber")
            body = f"{st}-legislature" if ch == "legislature" or st in ("ne", "dc") else f"{st}-{ch}"
            if not con.execute("SELECT 1 FROM body WHERE id=?", (body,)).fetchone():
                body = None
            con.execute("INSERT OR REPLACE INTO committee (id,body_id,parent_id,name,classification,url,source_id) VALUES (?,?,?,?,?,?, 'openstates')",
                        (cm["id"], body, cm.get("parent"), cm["name"], cm.get("classification"), (cm.get("links") or [{}])[0].get("url")))
            for mem in cm.get("members", []) or []:
                if mem.get("person_id") and con.execute("SELECT 1 FROM person WHERE id=?", (mem["person_id"],)).fetchone():
                    con.execute("INSERT INTO committee_membership (committee_id,person_id,role) VALUES (?,?,?)", (cm["id"], mem["person_id"], mem.get("role")))
            c["committees"] += 1
    return c
