"""Roll-call votes of the House and Senate, one XML file per vote (public domain).
House: https://clerk.house.gov/Votes  ·  Senate: https://www.senate.gov/legislative/votes_new.htm"""
import time
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import datetime

from ..db import add_source, bill_for, person_for, upsert
from ..fetch import fetch

HOUSE, SENATE = "house-clerk-votes", "senate-votes"
HOUSE_URL, SENATE_URL = "https://clerk.house.gov", "https://www.senate.gov"
TALLY = {"Yea": "yea", "Aye": "yea", "Guilty": "yea", "Nay": "nay", "No": "nay", "Not Guilty": "nay",
         "Present": "present", "Present, Giving Live Pair": "present", "Not Voting": "not_voting"}


def _text(node, path):
    found = node.find(path)
    return found.text.strip() if found is not None and found.text else None


def _number(node, path):
    return int(_text(node, path) or 0)


def _house_vote(con, congress, session, url, root):
    m = root.find("vote-metadata")
    roll = _number(m, "rollcall-num")
    legis = (_text(m, "legis-num") or "").rsplit(" ", 1)
    totals = m.find("vote-totals/totals-by-vote")
    by_candidate = {_text(c, "candidate"): _number(c, "candidate-total") for c in m.findall("vote-totals/totals-by-candidate")}
    event = {
        "id": f"us-{congress}-{session}-h-{roll}", "body_id": "us-house", "congress": congress, "session": session,
        "bill_id": bill_for(con, congress, legis[0], legis[1]) if len(legis) == 2 else None, "roll_number": roll,
        "date": datetime.strptime(_text(m, "action-date"), "%d-%b-%Y").date().isoformat(),
        "time": m.find("action-time").get("time-etz"), "question": _text(m, "vote-question"), "motion": _text(m, "vote-desc"),
        "vote_type": _text(m, "vote-type"), "result": _text(m, "vote-result"), "url": url, "source_id": HOUSE}
    if totals is not None:
        expected = {"yea": _number(totals, "yea-total"), "nay": _number(totals, "nay-total"),
                    "present": _number(totals, "present-total"), "not_voting": _number(totals, "not-voting-total")}
        event.update(expected)
    else:  # an election: members name a candidate
        expected = {name: n for name, n in by_candidate.items() if n}
    cast = [("bioguide", v.find("legislator").get("name-id"), _text(v, "vote")) for v in root.findall("vote-data/recorded-vote")]
    return event, cast, expected, totals is not None


def _senate_vote(con, congress, session, url, root):
    roll = _number(root, "vote_number")
    when = datetime.strptime(" ".join(_text(root, "vote_date").split()), "%B %d, %Y, %I:%M %p")
    expected = {"yea": _number(root, "count/yeas"), "nay": _number(root, "count/nays"),
                "present": _number(root, "count/present"), "not_voting": _number(root, "count/absent")}
    event = {
        "id": f"us-{congress}-{session}-s-{roll}", "body_id": "us-senate", "congress": congress, "session": session,
        "bill_id": bill_for(con, _text(root, "document/document_congress"), _text(root, "document/document_type"),
                            _text(root, "document/document_number")),
        "roll_number": roll, "date": when.date().isoformat(), "time": when.strftime("%H:%M"),
        "question": _text(root, "question"), "motion": _text(root, "vote_title"),
        "threshold": _text(root, "majority_requirement"), "result": _text(root, "vote_result"), "url": url,
        "source_id": SENATE, **expected}
    cast = [("lis", _text(v, "lis_member_id"), _text(v, "vote_cast")) for v in root.findall("members/member")]
    return event, cast, expected, True


def _store(con, event, cast, expected, tallied):
    """Check the member rows against the file's own totals, then write and commit the vote."""
    options = Counter(option for _, _, option in cast)
    counted = Counter()
    for option, n in options.items():
        counted[TALLY[option] if tallied else option] += n
    if {k: v for k, v in counted.items() if v} != {k: v for k, v in expected.items() if v}:
        raise ValueError(f"{event['id']}: the file's totals {expected} do not match its member rows {dict(counted)}")
    voters = [(person_for(con, scheme, value), f"{scheme} {value}", option) for scheme, value, option in cast]
    unknown = sorted(label for pid, label, _ in voters if not pid)
    if unknown:
        raise ValueError(f"{event['id']}: no person for voters: {', '.join(unknown)}")
    upsert(con, "vote_event", event, ("id",))
    for pid, _, option in voters:
        upsert(con, "vote_position", {"vote_event_id": event["id"], "person_id": pid, "option": option}, ("vote_event_id", "person_id"))
    con.commit()


def load(con, archive_dir, congress, session, house_url=HOUSE_URL, senate_url=SENATE_URL, delay=1.0,
         chambers=("house", "senate"), until=None, clock=time.monotonic):
    """Fetch and load every roll call of one session that is not yet in the store.

    delay: seconds to wait between requests. The Senate's site refused a run at about two a second.
    chambers: which of "house" and "senate" to load.
    until: a time on `clock` after which no further vote is fetched; the votes stored so far are kept. None: no limit.
    Returns {"house": votes stored for the session, "senate": the same}.
    Raises ValueError naming any voter who matches no person, or any vote whose totals disagree with its rows.
    """
    add_source(con, HOUSE, "Clerk of the House: roll call votes", f"{HOUSE_URL}/Votes", "public domain")
    add_source(con, SENATE, "U.S. Senate: roll call votes", f"{SENATE_URL}/legislative/votes_new.htm", "public domain")
    year = 2 * congress + 1786 + session
    stored = lambda body: {r[0] for r in con.execute(
        "SELECT roll_number FROM vote_event WHERE congress = %s AND session = %s AND body_id = %s", (congress, session, body))}

    late = lambda: until is not None and clock() >= until

    # One vote at a time, each committed, so a run the server cuts short keeps what it has.
    roll = max(stored("us-house"), default=0) + 1
    while "house" in chambers and not late():  # the Clerk publishes no list; a missing vote comes back as a short error document
        url = f"{house_url}/evs/{year}/roll{roll:03d}.xml"
        root = ET.parse(fetch(con, HOUSE, url, archive_dir).path).getroot()
        if root.tag != "rollcall-vote":
            break
        _store(con, *_house_vote(con, congress, session, url, root))
        roll += 1
        time.sleep(delay)
    if "senate" not in chambers or late():
        return {"house": len(stored("us-house")), "senate": len(stored("us-senate"))}
    menu = fetch(con, SENATE, f"{senate_url}/legislative/LIS/roll_call_lists/vote_menu_{congress}_{session}.xml", archive_dir)
    listed = {int(v.text) for v in ET.parse(menu.path).getroot().findall("votes/vote/vote_number")}
    for number in sorted(listed - stored("us-senate")):
        if late():
            break
        url = f"{senate_url}/legislative/LIS/roll_call_votes/vote{congress}{session}/vote_{congress}_{session}_{number:05d}.xml"
        _store(con, *_senate_vote(con, congress, session, url, ET.parse(fetch(con, SENATE, url, archive_dir).path).getroot()))
        time.sleep(delay)
    return {"house": len(stored("us-house")), "senate": len(stored("us-senate"))}
