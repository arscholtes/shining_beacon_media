"""Roll-call votes of the House and Senate, one XML file per vote, and for a House vote past 999 the vote's page on the
Clerk's site (public domain). House: https://clerk.house.gov/Votes  ·  Senate: https://www.senate.gov/legislative/votes_new.htm"""
import re
import time
import urllib.error
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import date, datetime, timedelta
from html.parser import HTMLParser

from psycopg.types.json import Jsonb

from .. import db
from ..db import add_source, bill_for, bill_named, person_for, upsert
from ..fetch import QUIET_LIMIT, REFUSED, archive_path, fetch, refusal

HOUSE, SENATE = "house-clerk-votes", "senate-votes"
HOUSE_URL, SENATE_URL = "https://clerk.house.gov", "https://www.senate.gov"
TALLY = {"Yea": "yea", "Aye": "yea", "Guilty": "yea", "Nay": "nay", "No": "nay", "Not Guilty": "nay",
         "Present": "present", "Present, Giving Live Pair": "present", "Not Voting": "not_voting"}
TOTALS = ("yea", "nay", "present", "not_voting")
LAST_XML = 999  # the Clerk's XML files are numbered roll001 to roll999; a vote past that has only its page
NOT_FOUND = "Roll Call Vote not found."  # the Clerk's page for a vote not held, the one page that may end the House list after a 500
SENATE_DELAY = 5.0  # seconds between requests to the Senate's vote files, which refused about 1,600 an hour on Nov. 29, 2026
# Seconds before asking once more for a vote page the Clerk failed: it answered 400 to 2 of 35 asks from Dec. 29 to 31, 2026,
# and 200 to the same page asked again.
PAGE_RETRY = 5.0
# senate.gov redirects the file of a vote its menu lists but has not published yet to this page.
UNPUBLISHED = "<title>U.S. Senate: Roll Call Vote Unavailable</title>"
# How long after a session opens a source may still have nothing for it: on Jan. 2, 2027, the day before the 120th Congress
# convened, GovInfo had no bill file of it and senate.gov's address for its list of votes gave the 119th's last list.
NEW_SESSION = timedelta(days=30)
PAGE_TOTALS = {"yea": "yea", "aye": "yea", "nay": "nay", "no": "nay", "present": "present", "not voting": "not_voting"}


def _text(node, path):
    found = node.find(path)
    return found.text.strip() if found is not None and found.text else None


def _number(node, path):
    return int(_text(node, path) or 0)


def _house_vote(con, congress, session, url, root):
    m = root.find("vote-metadata")
    _same_session(url, congress, session, _text(m, "congress"), (_text(m, "session") or "")[:1])
    roll = _number(m, "rollcall-num")
    legis = (_text(m, "legis-num") or "").rsplit(" ", 1)
    totals = m.find("vote-totals/totals-by-vote")
    by_candidate = {_text(c, "candidate"): _number(c, "candidate-total") for c in m.findall("vote-totals/totals-by-candidate")}
    event = {
        "id": f"us-{congress}-{session}-h-{roll}", "body_id": "us-house", "congress": congress, "session": session,
        "bill_id": bill_for(con, congress, legis[0], legis[1]) if len(legis) == 2 else None, "roll_number": roll,
        "named_bill": bill_named(congress, legis[0], legis[1]) if len(legis) == 2 else None,
        "date": datetime.strptime(_text(m, "action-date"), "%d-%b-%Y").date().isoformat(),
        "time": m.find("action-time").get("time-etz"), "question": _text(m, "vote-question"), "motion": _text(m, "vote-desc"),
        "vote_type": _text(m, "vote-type"), "result": _text(m, "vote-result"), "url": url, "source_id": HOUSE}
    if totals is not None:
        expected = {"yea": _number(totals, "yea-total"), "nay": _number(totals, "nay-total"),
                    "present": _number(totals, "present-total"), "not_voting": _number(totals, "not-voting-total")}
        event.update(expected)
    else:  # an election: members name a candidate
        expected = {name: n for name, n in by_candidate.items() if n}
    cast = [("bioguide", v.find("legislator").get("name-id"), _text(v, "vote"),
             (_text(v, "legislator"), v.find("legislator").get("party"), v.find("legislator").get("state")))
            for v in root.findall("vote-data/recorded-vote")]
    return event, cast, expected, totals is not None


class _VotePage(HTMLParser):
    """The parts of a vote's page on the Clerk's site that the loader reads. members stays None on a page with no vote."""

    def __init__(self):
        super().__init__()
        self.labels, self.text, self.members = {}, {}, None
        self._open, self._link = [], None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        # The screen-reader labels give the vote type in the Clerk's capitals, as its XML does ("YEA-AND-NAY").
        name, _, value = (a.get("aria-label") or "").partition(", ")
        if value:
            self.labels.setdefault(name.lower(), value)
        if tag == "tbody" and a.get("id") == "member-votes":
            self.members = []
        elif tag == "a" and self.members is not None:
            self._link = a.get("href")
        css = (a.get("class") or "").split()
        part = ("title" if tag == "h1" and a.get("id") == "pageDetail" else "bill" if "legisNum" in css
                else "heading" if "heading" in css and "heading" not in self.text
                else "vote" if a.get("data-label") == "vote"
                else "name" if tag == "a" and self.members is not None
                else "party" if a.get("data-label") == "party" and self.members is not None
                else "state" if a.get("data-label") == "state" and "visible-sm" in css and self.members is not None
                else None)
        if part:
            self.text[part] = ""
            self._open.append((tag, part))

    def handle_endtag(self, tag):
        if self._open and self._open[-1][0] == tag:
            _, part = self._open.pop()
            if part == "vote":
                self.members.append((_bioguide(self._link), self.text.pop("vote").strip(),
                                     *(self.text.pop(k, "").strip() or None for k in ("name", "party", "state"))))

    def handle_data(self, data):
        for _, part in self._open:
            self.text[part] += data


def _bioguide(href):
    """Returns the id a member link ends with: .../biodisplay.pl?index=A000014 or /Members/A000055."""
    found = re.search(r"(?:index=|/Members/)(\w+)$", href or "")
    return found and found.group(1)


def _house_page_text(con, url, archive_dir):
    """Returns the text of a vote's page on the Clerk's site, asked for once more after PAGE_RETRY seconds when the first
    request fails. Raises the second request's URLError when it fails too."""
    try:
        return fetch(con, HOUSE, url, archive_dir).path.read_text(encoding="utf-8")
    except urllib.error.URLError:
        time.sleep(PAGE_RETRY)
        return fetch(con, HOUSE, url, archive_dir).path.read_text(encoding="utf-8")


def _house_page(con, congress, session, url, html):
    """Returns the event, votes cast, expected totals and True for a vote's page on the Clerk's site, or None for its
    "Roll Call Vote not found." page."""
    page = _VotePage()
    page.feed(html)
    if page.members is None:
        return None
    roll = int(re.search(r"Roll Call (\d+)", page.text["title"]).group(1))
    legis = page.text.get("bill", "").strip().rsplit(" ", 1)
    when = datetime.strptime(" ".join(page.text["heading"].split("|")[0].split()), "%b %d, %Y, %I:%M %p")
    expected = {column: int(page.labels[label]) for label, column in PAGE_TOTALS.items() if label in page.labels}
    event = {
        "id": f"us-{congress}-{session}-h-{roll}", "body_id": "us-house", "congress": congress, "session": session,
        "bill_id": bill_for(con, congress, legis[0], legis[1]) if len(legis) == 2 else None, "roll_number": roll,
        "named_bill": bill_named(congress, legis[0], legis[1]) if len(legis) == 2 else None,
        "date": when.date().isoformat(), "time": when.strftime("%H:%M"),
        "question": page.labels.get("vote question"), "motion": page.labels.get("bill title & description"),
        "vote_type": page.labels.get("vote type"), "result": page.labels.get("status"), "url": url, "source_id": HOUSE, **expected}
    return event, [("bioguide", member, vote, (name, party, state)) for member, vote, name, party, state in page.members], expected, True


def _senate_vote(con, congress, session, url, root):
    _same_session(url, congress, session, _text(root, "congress"), _text(root, "session"))
    roll = _number(root, "vote_number")
    when = datetime.strptime(" ".join(_text(root, "vote_date").split()), "%B %d, %Y, %I:%M %p")
    expected = {"yea": _number(root, "count/yeas"), "nay": _number(root, "count/nays"),
                "present": _number(root, "count/present"), "not_voting": _number(root, "count/absent")}
    # The Senate's files of the 101st to 110th Congresses name a measure with no Congress; a vote is on its own Congress's bills.
    measure = (_text(root, "document/document_congress") or congress, _text(root, "document/document_type"), _text(root, "document/document_number"))
    event = {
        "id": f"us-{congress}-{session}-s-{roll}", "body_id": "us-senate", "congress": congress, "session": session,
        "bill_id": bill_for(con, *measure),
        "named_bill": bill_named(*measure),
        "roll_number": roll, "date": when.date().isoformat(), "time": when.strftime("%H:%M"),
        "question": _text(root, "question"), "motion": _text(root, "vote_title"),
        "threshold": _text(root, "majority_requirement"), "result": _text(root, "vote_result"), "url": url,
        "source_id": SENATE, **expected}
    cast = [("lis", _text(v, "lis_member_id"), _text(v, "vote_cast"), (_text(v, "member_full"), _text(v, "party"), _text(v, "state")))
            for v in root.findall("members/member")]
    return event, cast, expected, True


def _same_session(url, congress, session, says_congress, says_session):
    """Raises ValueError unless a vote file names the Congress and session at its address: senate.gov has answered one
    session's address with another session's list."""
    if (says_congress, says_session) != (str(congress), str(session)):
        raise ValueError(f"{url}: a vote of the {says_congress}th Congress, session {says_session}, at the address of the {congress}th's session {session}")


def _senate_file(url, path):
    """Returns the root of a Senate vote file, or None when senate.gov answered with its Roll Call Vote Unavailable page:
    a vote its menu lists that it has not published yet. Raises ValueError naming any other answer."""
    if UNPUBLISHED in path.read_text(encoding="utf-8", errors="replace"):
        return None
    try:
        root = ET.parse(path).getroot()
    except ET.ParseError as error:
        raise ValueError(f"{url}: neither a vote file nor the Senate's Roll Call Vote Unavailable page ({error})") from error
    if root.tag != "roll_call_vote":
        raise ValueError(f"{url}: a <{root.tag}> document, not a vote file")
    return root


def _store(con, event, cast, expected, tallied):
    """Write and commit a vote as its file gives it: every row it lists, its totals, and, when the file's own totals differ
    from its rows, both. A voter we hold no person for is kept in vote_listed_voter as the file lists them."""
    counted = Counter(TALLY[option] if tallied else option for _, _, option, _ in cast)
    differ = {k: v for k, v in counted.items() if v} != {k: v for k, v in expected.items() if v}
    if differ and tallied:
        event.update({total: counted[total] for total in TOTALS})
    event["stated_totals"] = Jsonb(expected) if differ else None
    event.setdefault("source_note", None)
    upsert(con, "vote_event", event, ("id",))
    for scheme, value, option, (name, party, state) in cast:
        pid = person_for(con, scheme, value)
        if pid:
            upsert(con, "vote_position", {"vote_event_id": event["id"], "person_id": pid, "option": option}, ("vote_event_id", "person_id"))
        else:
            upsert(con, "vote_listed_voter", {"vote_event_id": event["id"], "scheme": scheme, "value": value, "name": name, "party": party,
                                              "state": state, "option": option}, ("vote_event_id", "scheme", "value"))
    con.commit()


def sitting(today):
    """Returns the Congress and session sitting on `today`, a date: (119, 2) on Dec. 30, 2026. A Congress convenes on
    January 3 of an odd year, and its second session on January 3 of the next."""
    term_year = today.year - (1 if (today.month, today.day) < (1, 3) else 0)
    return (term_year - 1789) // 2 + 1, 2 - term_year % 2


def opened(congress, session):
    """Returns the day a session of Congress opens, January 3 of its year: Jan. 3, 2027 for (120, 1)."""
    return date(2 * congress + 1786 + session, 1, 3)


def new_session(congress, session, today=None):
    """Returns whether `today` (None is today) falls in the first NEW_SESSION of a session, while a source may have published
    nothing of it yet."""
    return opened(congress, session) <= (today or date.today()) < opened(congress, session) + NEW_SESSION


def link_named_bills(con):
    """Links each stored vote to the bill its file names once that bill is stored. Returns how many it linked."""
    linked = con.execute("UPDATE vote_event SET bill_id = named_bill WHERE bill_id IS NULL AND named_bill IN (SELECT id FROM bill)").rowcount
    if linked:
        db.changed["vote_event"] += linked
    return linked


def name_bills(con, archive_dir):
    """Names the bill each stored House and Senate vote's saved file names, for a vote stored before votes kept that name,
    then links the votes whose bill is stored. Downloads nothing. Returns {"named": votes given a bill's name, "no_copy":
    votes whose saved file was not found}."""
    named, no_copy = 0, 0
    for vote_id, source_id, url, congress, session in con.execute(
            "SELECT id, source_id, url, congress, session FROM vote_event WHERE named_bill IS NULL AND source_id IN (%s, %s) ORDER BY id",
            (HOUSE, SENATE)).fetchall():
        path = archive_path(archive_dir, source_id, url)
        if not path.exists():
            no_copy += 1
            continue
        if source_id == SENATE:
            event = _senate_vote(con, congress, session, url, ET.parse(path).getroot())[0]
        elif url.endswith(".xml"):
            event = _house_vote(con, congress, session, url, ET.parse(path).getroot())[0]
        else:
            event = _house_page(con, congress, session, url, path.read_text(encoding="utf-8"))[0]
        if event["named_bill"]:
            con.execute("UPDATE vote_event SET named_bill = %s WHERE id = %s", (event["named_bill"], vote_id))
            db.changed["vote_event"] += 1
            named += 1
    link_named_bills(con)
    return {"named": named, "no_copy": no_copy}


def load(con, archive_dir, congress, session, house_url=HOUSE_URL, senate_url=SENATE_URL, delay=1.0,
         chambers=("house", "senate"), until=None, clock=time.monotonic, senate_delay=SENATE_DELAY, quiet_limit=QUIET_LIMIT, today=None):
    """Fetch and load every roll call of one session that is not yet in the store.

    delay: seconds to wait between requests to the Clerk. senate_delay: the same for the Senate, which refuses a faster pace.
    chambers: which of "house" and "senate" to load.
    until: a time on `clock` after which no further vote is fetched; the votes stored so far are kept. None: no limit.
    quiet_limit: how long a chamber may refuse or ignore every request before the run fails.
    today: the day the run is on, for whether the session is new (new_session); None is today.
    Returns {"house": votes stored for the session, "senate": the same, "senate_waiting": the numbers of votes the Senate
    lists but has not published yet, which the next run asks for again, "refused": {chamber: why its part ended early} for
    a chamber that refused or did not answer a request, which the next run tries again}, and "no_senate_list", saying why,
    when the Senate has no list yet for a new session we hold no Senate vote of: the list at its address is another
    session's, or it is refused while the last session's list answers. Raises ValueError for a vote still unpublished a day
    after we first asked for it, a vote file of another session, or another session's list at a time the Senate must have
    this session's, and RuntimeError for a chamber quiet past `quiet_limit`.
    Every vote is kept as its file gives it; see _store for a voter we hold no person for and totals that disagree.
    A vote the Senate's list marks as having no data is kept with the Senate's note and no totals or rows.
    """
    add_source(con, HOUSE, "Clerk of the House: roll call votes", f"{HOUSE_URL}/Votes", "public domain")
    add_source(con, SENATE, "U.S. Senate: roll call votes", f"{SENATE_URL}/legislative/votes_new.htm", "public domain")
    link_named_bills(con)  # a bill stored since the last run may be one that a stored vote names
    year = opened(congress, session).year
    stored = lambda body: {r[0] for r in con.execute(
        "SELECT roll_number FROM vote_event WHERE congress = %s AND session = %s AND body_id = %s", (congress, session, body))}

    late = lambda: until is not None and clock() >= until

    # One vote at a time, each committed, so a run the server cuts short keeps what it has.
    roll = max(stored("us-house"), default=0) + 1
    refused = {}
    waiting = []
    no_list_yet = lambda: new_session(congress, session, today) and not stored("us-senate")
    held = lambda **note: {"house": len(stored("us-house")), "senate": len(stored("us-senate")), "senate_waiting": waiting,
                           "refused": refused, **note}
    try:
        # The Clerk publishes no list. A missing vote comes back as a short error document, or as a 500 that its page explains.
        while "house" in chambers and not late():
            url = f"{house_url}/evs/{year}/roll{roll:03d}.xml"
            try:
                root = ET.parse(fetch(con, HOUSE, url, archive_dir).path).getroot()
            except urllib.error.HTTPError as error:
                past_xml = roll > LAST_XML and error.code == 404
                if not past_xml and error.code != 500:
                    raise
                page = f"{house_url}/Votes/{year}{roll}"
                try:
                    html = _house_page_text(con, page, archive_dir)
                except urllib.error.URLError:
                    if past_xml:
                        raise
                    raise error  # with no page to say whether the vote was held, the file's 500 stands
                vote = _house_page(con, congress, session, page, html)
                if not past_xml and (vote is not None or NOT_FOUND not in html):
                    raise error  # only the "not found" page says a vote was not held; a held vote, or any other page, keeps the file's 500
            else:
                vote = _house_vote(con, congress, session, url, root) if root.tag == "rollcall-vote" else None
            if vote is None:
                break
            _store(con, *vote)
            roll += 1
            time.sleep(delay)
    except urllib.error.URLError as error:
        refused["house"] = refusal(con, HOUSE, error, quiet_limit)
    if "senate" not in chambers or late():
        return held()
    lists = f"{senate_url}/legislative/LIS/roll_call_lists"
    menu_url = f"{lists}/vote_menu_{congress}_{session}.xml"
    try:
        try:
            menu = fetch(con, SENATE, menu_url, archive_dir)
        except urllib.error.HTTPError as error:
            if not (error.code in REFUSED and no_list_yet()):
                raise
            last = (congress, 1) if session == 2 else (congress - 1, 2)
            fetch(con, SENATE, f"{lists}/vote_menu_{last[0]}_{last[1]}.xml", archive_dir)  # refused too, the Senate is refusing us: the outer except counts it
            return held(no_senate_list=f"the Senate refused its list for the {congress}th Congress, session {session}, and answered with the last session's: "
                                       "it has not published the new one yet")
        root = ET.parse(menu.path).getroot()
        says = ((root.findtext("congress") or "").strip(), (root.findtext("session") or "").strip())
        if says != (str(congress), str(session)):
            if not no_list_yet():  # a session we hold a vote of has a list, and by a month in it must have one
                raise ValueError(f"{menu_url}: the Senate's list for the {says[0]}th Congress, session {says[1]}, at the address of the {congress}th's session {session}")
            return held(no_senate_list=f"the Senate's list at the address for the {congress}th Congress, session {session} is its list for the "
                                       f"{says[0]}th Congress, session {says[1]}: it has no list for this session yet")
        entries = root.findall("votes/vote")
        listed = {int(v.findtext("vote_number")) for v in entries}
        # The Senate marks a vote held in secret session data_available="no"; that vote's file has placeholder totals and rows.
        unavailable = {int(v.findtext("vote_number")): v.findtext("title").strip() for v in entries if v.get("data_available") == "no"}
        for number in sorted(listed - stored("us-senate")):
            if late():
                break
            url = f"{senate_url}/legislative/LIS/roll_call_votes/vote{congress}{session}/vote_{congress}_{session}_{number:05d}.xml"
            root = _senate_file(url, fetch(con, SENATE, url, archive_dir).path)
            if root is None:
                first_asked_long_ago = con.execute("SELECT min(requested_at) < now() - interval '1 day' FROM fetch_log WHERE url = %s AND status = 200",
                                                   (url,)).fetchone()[0]
                if first_asked_long_ago:
                    raise ValueError(f"the Senate has listed vote {number} for more than a day without publishing its file: {url}")
                waiting.append(number)
                time.sleep(senate_delay)
                continue
            event, cast, expected, tallied = _senate_vote(con, congress, session, url, root)
            if number in unavailable:
                event.update({total: None for total in TOTALS}, source_note=unavailable[number])
                cast, expected = [], {}
            _store(con, event, cast, expected, tallied)
            time.sleep(senate_delay)
    except urllib.error.URLError as error:
        refused["senate"] = refusal(con, SENATE, error, quiet_limit)
    return held()
