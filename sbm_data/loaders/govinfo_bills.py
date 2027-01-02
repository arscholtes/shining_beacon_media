"""Federal bills, their actions and cosponsors, from GovInfo's bulk bill-status files (public domain).
Layout: https://www.govinfo.gov/bulkdata/BILLSTATUS  ·  fields: https://github.com/usgpo/bill-status"""
import hashlib
import urllib.error
import xml.etree.ElementTree as ET
import zipfile

from .. import db
from ..db import add_source, person_for, upsert
from ..fetch import fetch, is_loaded, mark_loaded
from .roll_calls import new_session

SOURCE = "govinfo-billstatus"
GOVINFO = "https://www.govinfo.gov"
TYPES = {"hr": "H.R.", "s": "S.", "hjres": "H.J.Res.", "sjres": "S.J.Res.", "hconres": "H.Con.Res.",
         "sconres": "S.Con.Res.", "hres": "H.Res.", "sres": "S.Res."}
BODY = {"House": "us-house", "Senate": "us-senate"}
OLDER_LAYOUT = "1.0.0"  # GovInfo's first layout, which a few files still use, names its version inside <bill>


def _text(node, path):
    found = node.find(path)
    return found.text.strip() if found is not None and found.text else None


def _action_key(a):
    return hashlib.sha256("|".join(v or "" for v in a.values()).encode()).hexdigest()


def _replace_children(con, table, bill_id, key_column, rows):
    """Make the bill's rows in `table` exactly `rows`, keyed by key_column."""
    for row in rows:
        upsert(con, table, row, ("bill_id", key_column))
    gone = con.execute(f"DELETE FROM {table} WHERE bill_id = %s AND NOT ({key_column} = ANY(%s))",
                       (bill_id, [r[key_column] for r in rows])).rowcount
    if gone:
        db.changed[table] += gone


def _bill(con, congress, name, xml, unknown):
    """Load one bill-status document; `name` is its file name in the zip. Bioguide ids with no person are added to `unknown`.
    Raises ValueError naming the file when its type, number or origin chamber is not one this loader knows."""
    b = ET.fromstring(xml).find("bill")
    older = _text(b, "version") == OLDER_LAYOUT
    kind = (_text(b, "billType" if older else "type") or "").lower()
    number = _text(b, "billNumber" if older else "number")
    chamber = _text(b, "originChamber")
    if kind not in TYPES or not number or chamber not in BODY:
        raise ValueError(f"{name}: bill type {kind!r}, number {number!r} and origin chamber {chamber!r} are not all ones this loader knows")
    bill_id = f"us-{congress}-{kind}-{number}"

    def person(bioguide):
        pid = person_for(con, "bioguide", bioguide)
        if not pid:
            unknown.add(bioguide)
        return pid

    sponsor = b.find("sponsors/item")
    summaries = sorted(b.findall("summaries/summary"), key=lambda s: _text(s, "updateDate") or "")
    law = b.find("laws/item")
    upsert(con, "bill", {
        "id": bill_id, "body_id": BODY[chamber], "session": str(congress),
        "identifier": f"{TYPES[kind]} {number}", "title": _text(b, "title"),
        "short_title": next((_text(t, "title") for t in b.findall("titles/item")
                             if (_text(t, "titleType") or "").startswith("Short Title(s) as Introduced")), None),
        "summary": (_text(summaries[-1], "cdata/text") or _text(summaries[-1], "text")) if summaries else None,
        "introduced": _text(b, "introducedDate"),
        "sponsor_id": person(_text(sponsor, "bioguideId")) if sponsor is not None else None,
        "status_text": _text(b, "latestAction/text"), "law_number": _text(law, "number") if law is not None else None,
        "url": _text(b, "legislationUrl"), "source_id": SOURCE}, ("id",))

    actions = []
    for item in b.findall("actions/item"):
        a = {"date": _text(item, "actionDate"), "action_time": _text(item, "actionTime"),
             "actor": _text(item, "sourceSystem/name"), "description": _text(item, "text"),
             "classification": _text(item, "type"), "action_code": _text(item, "actionCode"),
             "roll_call_url": _text(item, "recordedVotes/recordedVote/url")}
        actions.append({"bill_id": bill_id, "action_key": _action_key(a), **a, "source_system": a["actor"]})
    _replace_children(con, "bill_action", bill_id, "action_key", list({a["action_key"]: a for a in actions}.values()))

    cosponsors = {}
    for item in b.findall("cosponsors/item"):
        pid = person(_text(item, "bioguideId"))
        if pid:
            cosponsors[pid] = {"bill_id": bill_id, "person_id": pid, "date": _text(item, "sponsorshipDate"),
                               "withdrawn": _text(item, "sponsorshipWithdrawnDate"),
                               "original": _text(item, "isOriginalCosponsor") == "True"}
    _replace_children(con, "bill_cosponsor", bill_id, "person_id", list(cosponsors.values()))


def load(con, archive_dir, congress, base_url=GOVINFO, today=None):
    """Fetch the eight bill-status zips for one Congress and load any not yet loaded.

    Returns {"files": documents in the zips, "bills": bills stored for that Congress}, with "not_published": the kinds GovInfo
    has never had a zip for, in the Congress's first 30 days only (roll_calls.NEW_SESSION; today, None for today, is the run's day); a 404
    after that, or for a past Congress, is raised.
    Raises ValueError naming every sponsor or cosponsor id that matches no person.
    """
    add_source(con, SOURCE, "GovInfo bulk data: bill status", f"{GOVINFO}/bulkdata/BILLSTATUS", "public domain")
    # Every download first: fetch commits, and the load below must be one transaction.
    zips, not_published = [], []
    for kind in TYPES:
        url = f"{base_url}/bulkdata/BILLSTATUS/{congress}/{kind}/BILLSTATUS-{congress}-{kind}.zip"
        try:
            zips.append(fetch(con, SOURCE, url, archive_dir))
        except urllib.error.HTTPError as error:
            answered = con.execute("SELECT 1 FROM fetch_log WHERE url = %s AND status = 200", (url,)).fetchone()
            if error.code != 404 or answered or not new_session(congress, 1, today):
                raise
            not_published.append(kind)
    files, unknown, loaded = 0, set(), []
    for got in zips:
        with zipfile.ZipFile(got.path) as z:
            names = [n for n in z.namelist() if n.endswith(".xml")]
            files += len(names)
            if is_loaded(con, got.id):
                continue
            for name in names:
                _bill(con, congress, name, z.read(name), unknown)
        loaded.append(got.id)
    if unknown:
        raise ValueError(f"no person for Bioguide ids: {', '.join(sorted(unknown))}")
    for fetch_id in loaded:
        mark_loaded(con, fetch_id)
    bills = con.execute("SELECT count(*) FROM bill WHERE source_id = %s AND session = %s", (SOURCE, str(congress))).fetchone()[0]
    result = {"files": files, "bills": bills}
    if not_published:
        result["not_published"] = not_published
    return result
