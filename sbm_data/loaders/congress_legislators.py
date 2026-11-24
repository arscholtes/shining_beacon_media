"""Every member of Congress since 1789, their terms, social accounts, committees; presidents and VPs.
Source: github.com/unitedstates/congress-legislators (public domain)."""
import yaml
from .geo import state_id, US

TERRITORY_OFFICE = {"PR": "Resident Commissioner", "DC": "Delegate", "GU": "Delegate", "VI": "Delegate", "AS": "Delegate", "MP": "Delegate"}
PLATFORMS = {"twitter": "x", "facebook": "facebook", "youtube": "youtube", "instagram": "instagram", "bluesky": "bluesky", "mastodon": "mastodon"}


def _cd(con, st, district):
    jid = f"{state_id(st)}/cd:{district}"
    name = f"{st} at-large" if str(district) in ("0", "-1") else f"{st}-{district}"
    con.execute("INSERT OR IGNORE INTO jurisdiction (id,name,type,parent_id,abbr) VALUES (?,?,?,?,?)",
                (jid, name, "congressional_district", state_id(st), st))
    return jid


def _person(con, p, sid):
    i, n, b = p["id"], p["name"], p.get("bio", {})
    name = n.get("official_full") or " ".join(x for x in [n.get("first"), n.get("middle"), n.get("last"), n.get("suffix")] if x)
    pid = i.get("bioguide") or f"sbm-exec-{n.get('last','').lower()}-{(b.get('birthday') or '')[:4]}"
    con.execute("""INSERT OR REPLACE INTO person (id,name,given_name,family_name,birth_date,gender,bioguide,govtrack,fec_ids,wikipedia,ballotpedia,source_id)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                (pid, name, n.get("first"), n.get("last"), b.get("birthday"), b.get("gender"), i.get("bioguide"),
                 str(i.get("govtrack") or "") or None, ",".join(i.get("fec", [])) or None, i.get("wikipedia"), i.get("ballotpedia"), sid))
    return pid


def _congresses_for(con, start, end):
    return [r[0] for r in con.execute("SELECT number FROM congress WHERE start_date < ? AND end_date > ?", (end, start))]


def load(con, repo):
    con.execute("INSERT OR REPLACE INTO source VALUES ('congress-legislators','unitedstates/congress-legislators','https://github.com/unitedstates/congress-legislators','CC0 / public domain',datetime('now'))")
    counts = {"people": 0, "terms": 0}
    for fname, is_current in (("legislators-historical.yaml", False), ("legislators-current.yaml", True)):
        for p in yaml.safe_load(open(f"{repo}/{fname}")):
            pid = _person(con, p, "congress-legislators")
            counts["people"] += 1
            terms = p["terms"]
            for k, t in enumerate(terms):
                st = t["state"]
                if t["type"] == "sen":
                    body, office, jur, dist = "us-senate", "Senator", state_id(st), None
                else:
                    body = "us-house"
                    office = TERRITORY_OFFICE.get(st, "Representative")
                    dist = t.get("district")
                    jur = _cd(con, st, dist) if dist is not None else state_id(st)
                status = "current" if (is_current and k == len(terms) - 1) else "served"
                cur = con.execute("""INSERT INTO term (person_id,body_id,office,jurisdiction_id,district,party,start_date,end_date,status,senate_class,source_id)
                                     VALUES (?,?,?,?,?,?,?,?,?,?,'congress-legislators')""",
                                  (pid, body, office, jur, None if dist is None else str(dist), t.get("party"), t["start"], t["end"], status, t.get("class")))
                for c in _congresses_for(con, t["start"], t["end"]):
                    con.execute("INSERT OR IGNORE INTO term_congress VALUES (?,?)", (cur.lastrowid, c))
                counts["terms"] += 1
                if is_current and k == len(terms) - 1:
                    for kind, key in (("phone", "phone"), ("website", "url"), ("contact_form", "contact_form"), ("office", "address")):
                        if t.get(key):
                            con.execute("INSERT INTO contact VALUES (?,?,?,NULL)", (pid, kind, t[key]))
    # social accounts
    n = 0
    for s in yaml.safe_load(open(f"{repo}/legislators-social-media.yaml")):
        pid = s["id"].get("bioguide")
        if not pid:
            continue
        soc = s.get("social", {})
        for key, platform in PLATFORMS.items():
            if soc.get(key):
                con.execute("INSERT OR IGNORE INTO social_account (person_id,platform,handle,platform_user_id,kind,source_id) VALUES (?,?,?,?, 'official','congress-legislators')",
                            (pid, platform, str(soc[key]), str(soc.get(key + "_id") or "") or None))
                n += 1
    counts["social_accounts"] = n
    # committees
    for c in yaml.safe_load(open(f"{repo}/committees-current.yaml")):
        body = {"house": "us-house", "senate": "us-senate"}.get(c["type"])
        cid = c["thomas_id"]
        con.execute("INSERT OR REPLACE INTO committee (id,body_id,name,classification,url,jurisdiction_text,source_id) VALUES (?,?,?,?,?,?, 'congress-legislators')",
                    (cid, body, c["name"], c["type"], c.get("url"), c.get("jurisdiction")))
        for sc in c.get("subcommittees", []) or []:
            con.execute("INSERT OR REPLACE INTO committee (id,body_id,parent_id,name,classification,source_id) VALUES (?,?,?,?, 'subcommittee','congress-legislators')",
                        (cid + sc["thomas_id"], body, cid, sc["name"]))
    m = 0
    for cid, members in yaml.safe_load(open(f"{repo}/committee-membership-current.yaml")).items():
        for mem in members:
            if con.execute("SELECT 1 FROM committee WHERE id=?", (cid,)).fetchone() and mem.get("bioguide"):
                con.execute("INSERT INTO committee_membership (committee_id,person_id,role,party,rank) VALUES (?,?,?,?,?)",
                            (cid, mem["bioguide"], mem.get("title", "Member"), mem.get("party"), mem.get("rank")))
                m += 1
    counts["committee_memberships"] = m
    # presidents & vice presidents
    for p in yaml.safe_load(open(f"{repo}/executive.yaml")):
        pid = _person(con, p, "congress-legislators")
        for t in p["terms"]:
            body = "us-president" if t["type"] == "prez" else "us-vice-president"
            office = "President" if t["type"] == "prez" else "Vice President"
            status = "current" if t["end"] > "2026-11-23" and t["start"] <= "2026-11-23" else "served"
            con.execute("INSERT INTO term (person_id,body_id,office,jurisdiction_id,party,start_date,end_date,status,source_id) VALUES (?,?,?,?,?,?,?,?, 'congress-legislators')",
                        (pid, body, office, US, t.get("party"), t["start"], t["end"], status))
    return counts
