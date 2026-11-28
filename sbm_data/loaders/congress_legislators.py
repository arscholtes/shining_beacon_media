"""Every member of Congress since 1789, their terms, social accounts, committees; presidents and VPs.
Source: github.com/unitedstates/congress-legislators (public domain)."""
import yaml

from ..db import (CONTACT_KEY, SEAT_KEY, SOCIAL_KEY, add_identifier, add_source, insert_missing, keep_only, person_for, unlisted,
                  upsert, upsert_term)
from .geo import state_id, US

SOURCE = "congress-legislators"
TERRITORY_OFFICE = {"PR": "Resident Commissioner", "DC": "Delegate", "GU": "Delegate", "VI": "Delegate", "AS": "Delegate", "MP": "Delegate"}
PLATFORMS = {"twitter": "x", "facebook": "facebook", "youtube": "youtube", "instagram": "instagram", "bluesky": "bluesky", "mastodon": "mastodon"}
ID_SCHEMES = ("bioguide", "lis", "govtrack", "icpsr", "opensecrets", "thomas", "votesmart", "wikidata")


def _cd(con, st, district):
    jid = f"{state_id(st)}/cd:{district}"
    name = f"{st} at-large" if str(district) in ("0", "-1") else f"{st}-{district}"
    insert_missing(con, "jurisdiction", {"id": jid, "name": name, "type": "congressional_district",
                                         "parent_id": state_id(st), "abbr": st}, ("id",))
    return jid


def _seat(con, t):
    """Returns (body, office, jurisdiction, district) for one legislator term."""
    st = t["state"]
    if t["type"] == "sen":
        return "us-senate", "Senator", state_id(st), None
    dist = t.get("district")
    return "us-house", TERRITORY_OFFICE.get(st, "Representative"), _cd(con, st, dist) if dist is not None else state_id(st), dist


def _member_elect(con, p):
    """Returns the person recorded as elected to the seat this legislator now holds, or None."""
    t = p["terms"][-1]
    body, _, jur, _ = _seat(con, t)
    rows = con.execute("""SELECT pe.id, pe.name FROM term te JOIN person pe ON pe.id = te.person_id
                          WHERE te.status = 'elect' AND te.body_id = %s AND te.jurisdiction_id = %s AND te.start_date = %s""",
                       (body, jur, t["start"])).fetchall()
    same_name = [pid for pid, name in rows if p["name"]["last"].lower() in name.lower()]
    return same_name[0] if len(same_name) == 1 else None


def _person(con, p, write, seated=False):
    """Write one person with `write` (upsert or insert_missing) and their outside ids. Returns the person's id.

    seated: the record is a sitting legislator, who may already be here as a member-elect.
    """
    i, n, b = p["id"], p["name"], p.get("bio", {})
    name = n.get("official_full") or " ".join(x for x in [n.get("first"), n.get("middle"), n.get("last"), n.get("suffix")] if x)
    bioguide = i.get("bioguide")
    pid = bioguide and person_for(con, "bioguide", bioguide)
    if not pid and seated:
        pid = _member_elect(con, p)
    pid = pid or bioguide or f"sbm-exec-{n.get('last','').lower()}-{(b.get('birthday') or '')[:4]}"
    write(con, "person", {"id": pid, "name": name, "given_name": n.get("first"), "family_name": n.get("last"),
                          "birth_date": b.get("birthday"), "gender": b.get("gender"),
                          "wikipedia": i.get("wikipedia"), "ballotpedia": i.get("ballotpedia"), "source_id": SOURCE}, ("id",))
    for scheme in ID_SCHEMES:
        if i.get(scheme):
            add_identifier(con, scheme, i[scheme], pid, SOURCE)
    for old in i.get("bioguide_previous", []):
        # Its own scheme: the Bioguide has since given three of these old ids to other people.
        insert_missing(con, "person_identifier", {"scheme": "bioguide_previous", "value": old, "person_id": pid,
                                                  "source_id": SOURCE}, ("scheme", "value"))
    for fec in i.get("fec", []):
        add_identifier(con, "fec", fec, pid, SOURCE)
    return pid


def _congresses_for(con, start, end):
    return [r[0] for r in con.execute("SELECT number FROM congress WHERE start_date < %s AND end_date > %s", (end, start))]


def load(con, repo, today):
    """Load the dataset at `repo`. `today` (ISO date) decides which executive terms are current."""
    add_source(con, SOURCE, "unitedstates/congress-legislators", "https://github.com/unitedstates/congress-legislators", "CC0 / public domain")
    counts = {"people": 0, "terms": 0}
    by_bioguide = {}
    people, term_ids, contacts, accounts, seats = set(), [], set(), set(), set()
    for fname, is_current in (("legislators-historical.yaml", False), ("legislators-current.yaml", True)):
        for p in yaml.safe_load(open(f"{repo}/{fname}")):
            pid = _person(con, p, upsert, seated=is_current)
            people.add(pid)
            by_bioguide[p["id"]["bioguide"]] = pid
            counts["people"] += 1
            terms = p["terms"]
            for k, t in enumerate(terms):
                body, office, jur, dist = _seat(con, t)
                status = "current" if (is_current and k == len(terms) - 1) else "served"
                term_id = upsert_term(con, {"person_id": pid, "body_id": body, "office": office, "jurisdiction_id": jur,
                                            "district": None if dist is None else str(dist), "party": t.get("party"),
                                            "start_date": t["start"], "end_date": t["end"], "status": status,
                                            "senate_class": t.get("class"), "source_id": SOURCE})
                term_ids.append(term_id)
                for c in _congresses_for(con, t["start"], t["end"]):
                    insert_missing(con, "term_congress", {"term_id": term_id, "congress": c}, ("term_id", "congress"))
                counts["terms"] += 1
                if is_current and k == len(terms) - 1:
                    for kind, key in (("phone", "phone"), ("website", "url"), ("contact_form", "contact_form"), ("office", "address")):
                        if t.get(key):
                            upsert(con, "contact", {"person_id": pid, "kind": kind, "value": t[key], "note": None, "source_id": SOURCE}, CONTACT_KEY)
                            contacts.add((pid, kind, t[key], None))
    n = 0
    for s in yaml.safe_load(open(f"{repo}/legislators-social-media.yaml")):
        if not s["id"].get("bioguide"):
            continue
        pid = by_bioguide[s["id"]["bioguide"]]
        soc = s.get("social", {})
        for key, platform in PLATFORMS.items():
            if soc.get(key):
                insert_missing(con, "social_account", {"person_id": pid, "platform": platform, "handle": str(soc[key]),
                                                       "platform_user_id": str(soc.get(key + "_id") or "") or None,
                                                       "kind": "official", "source_id": SOURCE}, SOCIAL_KEY)
                accounts.add((pid, platform, str(soc[key])))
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
                upsert(con, "committee_membership", {"committee_id": cid, "person_id": by_bioguide[mem["bioguide"]], "role": mem.get("title", "Member"),
                                                     "party": mem.get("party"), "rank": mem.get("rank")}, SEAT_KEY)
                seats.add((cid, by_bioguide[mem["bioguide"]]))
                m += 1
    counts["committee_memberships"] = m
    for p in yaml.safe_load(open(f"{repo}/executive.yaml")):
        # A president who also served in Congress keeps the person row the legislator files wrote.
        pid = _person(con, p, insert_missing)
        people.add(pid)
        for t in p["terms"]:
            body = "us-president" if t["type"] == "prez" else "us-vice-president"
            office = "President" if t["type"] == "prez" else "Vice President"
            status = "current" if t["start"] <= today < t["end"] else "served"
            term_ids.append(upsert_term(con, {"person_id": pid, "body_id": body, "office": office, "jurisdiction_id": US, "party": t.get("party"),
                                           "start_date": t["start"], "end_date": t["end"], "status": status, "source_id": SOURCE}))
    keep_only(con, SOURCE, term_ids, contacts, accounts, seats)
    counts["unlisted"] = unlisted(con, SOURCE, people)
    return counts
