"""Every member of Congress since 1789, their terms, social accounts, committees; presidents and VPs.
Source: github.com/unitedstates/congress-legislators (public domain)."""
import yaml

from ..db import TERM_KEY, add_source, insert_missing, upsert, upsert_term
from .geo import state_id, US

SOURCE = "congress-legislators"
TERRITORY_OFFICE = {"PR": "Resident Commissioner", "DC": "Delegate", "GU": "Delegate", "VI": "Delegate", "AS": "Delegate", "MP": "Delegate"}
PLATFORMS = {"twitter": "x", "facebook": "facebook", "youtube": "youtube", "instagram": "instagram", "bluesky": "bluesky", "mastodon": "mastodon"}
SOCIAL_KEY = ("person_id", "platform", "handle")
CONTACT_KEY = ("person_id", "kind", "value", "note")


def _cd(con, st, district):
    jid = f"{state_id(st)}/cd:{district}"
    name = f"{st} at-large" if str(district) in ("0", "-1") else f"{st}-{district}"
    insert_missing(con, "jurisdiction", {"id": jid, "name": name, "type": "congressional_district",
                                         "parent_id": state_id(st), "abbr": st}, ("id",))
    return jid


def _person(con, p, write):
    """Write one person with `write` (upsert or insert_missing). Returns the person's id."""
    i, n, b = p["id"], p["name"], p.get("bio", {})
    name = n.get("official_full") or " ".join(x for x in [n.get("first"), n.get("middle"), n.get("last"), n.get("suffix")] if x)
    pid = i.get("bioguide") or f"sbm-exec-{n.get('last','').lower()}-{(b.get('birthday') or '')[:4]}"
    write(con, "person", {"id": pid, "name": name, "given_name": n.get("first"), "family_name": n.get("last"),
                          "birth_date": b.get("birthday"), "gender": b.get("gender"), "bioguide": i.get("bioguide"),
                          "govtrack": str(i.get("govtrack") or "") or None, "fec_ids": ",".join(i.get("fec", [])) or None,
                          "wikipedia": i.get("wikipedia"), "ballotpedia": i.get("ballotpedia"), "source_id": SOURCE}, ("id",))
    return pid


def _congresses_for(con, start, end):
    return [r[0] for r in con.execute("SELECT number FROM congress WHERE start_date < %s AND end_date > %s", (end, start))]


def load(con, repo, today):
    """Load the dataset at `repo`. `today` (ISO date) decides which executive terms are current."""
    add_source(con, SOURCE, "unitedstates/congress-legislators", "https://github.com/unitedstates/congress-legislators", "CC0 / public domain")
    counts = {"people": 0, "terms": 0}
    for fname, is_current in (("legislators-historical.yaml", False), ("legislators-current.yaml", True)):
        for p in yaml.safe_load(open(f"{repo}/{fname}")):
            pid = _person(con, p, upsert)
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
                term_id = upsert_term(con, {"person_id": pid, "body_id": body, "office": office, "jurisdiction_id": jur,
                                            "district": None if dist is None else str(dist), "party": t.get("party"),
                                            "start_date": t["start"], "end_date": t["end"], "status": status,
                                            "senate_class": t.get("class"), "source_id": SOURCE})
                for c in _congresses_for(con, t["start"], t["end"]):
                    insert_missing(con, "term_congress", {"term_id": term_id, "congress": c}, ("term_id", "congress"))
                counts["terms"] += 1
                if is_current and k == len(terms) - 1:
                    for kind, key in (("phone", "phone"), ("website", "url"), ("contact_form", "contact_form"), ("office", "address")):
                        if t.get(key):
                            insert_missing(con, "contact", {"person_id": pid, "kind": kind, "value": t[key], "note": None}, CONTACT_KEY)
    n = 0
    for s in yaml.safe_load(open(f"{repo}/legislators-social-media.yaml")):
        pid = s["id"].get("bioguide")
        if not pid:
            continue
        soc = s.get("social", {})
        for key, platform in PLATFORMS.items():
            if soc.get(key):
                insert_missing(con, "social_account", {"person_id": pid, "platform": platform, "handle": str(soc[key]),
                                                       "platform_user_id": str(soc.get(key + "_id") or "") or None,
                                                       "kind": "official", "source_id": SOURCE}, SOCIAL_KEY)
                n += 1
    counts["social_accounts"] = n
    for c in yaml.safe_load(open(f"{repo}/committees-current.yaml")):
        body = {"house": "us-house", "senate": "us-senate"}.get(c["type"])
        cid = c["thomas_id"]
        upsert(con, "committee", {"id": cid, "body_id": body, "name": c["name"], "classification": c["type"], "url": c.get("url"),
                                  "jurisdiction_text": c.get("jurisdiction"), "source_id": SOURCE}, ("id",))
        for sc in c.get("subcommittees", []) or []:
            upsert(con, "committee", {"id": cid + sc["thomas_id"], "body_id": body, "parent_id": cid, "name": sc["name"],
                                      "classification": "subcommittee", "source_id": SOURCE}, ("id",))
    m = 0
    for cid, members in yaml.safe_load(open(f"{repo}/committee-membership-current.yaml")).items():
        for mem in members:
            if con.execute("SELECT 1 FROM committee WHERE id = %s", (cid,)).fetchone() and mem.get("bioguide"):
                upsert(con, "committee_membership", {"committee_id": cid, "person_id": mem["bioguide"], "role": mem.get("title", "Member"),
                                                     "party": mem.get("party"), "rank": mem.get("rank")}, ("committee_id", "person_id"))
                m += 1
    counts["committee_memberships"] = m
    for p in yaml.safe_load(open(f"{repo}/executive.yaml")):
        # A president who also served in Congress keeps the person row the legislator files wrote.
        pid = _person(con, p, insert_missing)
        for t in p["terms"]:
            body = "us-president" if t["type"] == "prez" else "us-vice-president"
            office = "President" if t["type"] == "prez" else "Vice President"
            status = "current" if t["start"] <= today < t["end"] else "served"
            upsert(con, "term", {"person_id": pid, "body_id": body, "office": office, "jurisdiction_id": US, "party": t.get("party"),
                                 "start_date": t["start"], "end_date": t["end"], "status": status, "source_id": SOURCE}, TERM_KEY)
    return counts
