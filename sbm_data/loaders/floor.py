"""Whether each chamber is sitting, what the House and Senate did on the floor today, and what the House plans this week.
Sources (public domain): live.house.gov/data/floor.json (undocumented), senate.gov floor_schedule.xml, docs.house.gov
weekly floor schedule. Also the Senate Periodical Press Gallery's floor log (https://www.dailypress.senate.gov/, read
through WordPress's posts API), the work of a Senate office; the site gives no licence notice. All times are Eastern,
as published."""
import html
import json
import re
import urllib.error
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta
from functools import partial

from .. import db
from ..db import add_source, bill_for, upsert
from ..fetch import QUIET_LIMIT, fetch, refusal

HOUSE_DAY, SENATE_DAYS, HOUSE_WEEK = "house-floor-day", "senate-floor-days", "house-floor-week"
HOUSE_DAY_URL = "https://live.house.gov/data/floor.json"
SENATE_DAYS_URL = "https://www.senate.gov/legislative/schedule/floor_schedule.xml"
SENATE_LOG = "senate-floor-log"
SENATE_LOG_URL = "https://www.dailypress.senate.gov/wp-json/wp/v2/posts?per_page=3&_fields=id,link,title,content"
LOG_LINE = re.compile(r"(\d{1,2}):(\d{2}) ?([ap])\.? ?m\.* (.+)", re.I | re.S)
TIME_LIKE = re.compile(r"\d{1,2}[:;]\d{2}")
PARAGRAPH = re.compile(r"<p\b[^>]*>(.*?)</p>", re.S)


def house_week_url(day):
    """Returns the address of the House schedule for the week containing `day` (ISO date)."""
    d = date.fromisoformat(day)
    monday = (d - timedelta(days=d.weekday())).strftime("%Y%m%d")
    return f"https://docs.house.gov/floor/Download.aspx?file=/billsthisweek/{monday}/{monday}.xml"


def _when(text):
    """Returns a source timestamp as YYYY-MM-DDTHH:MM:SS, or None."""
    return text[:19] if text else None


def _legis(con, congress, legis_num):
    kind, _, number = (legis_num or "").strip().rpartition(" ")
    return bill_for(con, congress, kind, number)


def _house_day(con, archive_dir, url):
    day = json.loads(fetch(con, HOUSE_DAY, url, archive_dir).path.read_text(encoding="utf-8-sig"))
    congress = day["superEvent"]["congressNum"]
    upsert(con, "floor_day", {"body_id": "us-house", "convened_at": _when(day["startDate"]),
                              "legislative_day": datetime.strptime(day["_id"], "%Y%m%d").date().isoformat(),
                              "adjourned_at": _when(day.get("endDate")), "next_convene_at": _when(day.get("nextStartDate")),
                              "source_id": HOUSE_DAY}, ("body_id", "convened_at"))
    for e in day["subEvent"]:
        upsert(con, "floor_action", {"body_id": "us-house", "source_action_id": str(e["uniqueId"]), "acted_at": _when(e["actionTime"]),
                                     "action_code": e.get("actionId"), "legis_num": e.get("legisNum") or None,
                                     "bill_id": _legis(con, congress, e.get("legisNum")), "description": e.get("description"),
                                     "url": e.get("url"), "source_id": HOUSE_DAY}, ("body_id", "source_action_id"))
    return len(day["subEvent"])


def _senate_days(con, archive_dir, url):
    root = ET.parse(fetch(con, SENATE_DAYS, url, archive_dir).path).getroot()
    days = root.findall("LegislativeDay")
    for day in days:
        for s in day.findall("SessionDay"):
            upsert(con, "floor_day", {"body_id": "us-senate", "convened_at": _when(s.findtext("ConveneDate")),
                                      "legislative_day": day.get("LegislativeDayDate")[:10],
                                      "adjourned_at": _when(s.findtext("AdjournDate")),
                                      "next_convene_at": _when(s.findtext("NextConveneDate")),
                                      "next_is_pro_forma": True if s.findtext("IsNextConveneProforma") == "Y" else None,
                                      "source_id": SENATE_DAYS}, ("body_id", "convened_at"))
    return len(days)


def _text(fragment):
    """Returns an HTML fragment as plain text, with its whitespace collapsed."""
    spaced = re.sub(r"<br\s*/?>", " ", fragment)
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", spaced)).split())


def _senate_log(con, archive_dir, url, day):
    """Loads the Gallery's post for `day` (ISO date) as Senate floor actions, oldest line first. Returns the lines loaded.

    Each line that opens with a time becomes one row; a time read exactly gives acted_at, and any other is kept with no
    time and noted for a person (editorial ODDITIES "floor_log_time"). Paragraphs with no time are the announced schedule.
    """
    # The site's cache answers an address it has seen with a stale copy, for minutes after the post grows.
    posts = json.loads(fetch(con, SENATE_LOG, url, archive_dir, fresh=True).path.read_text(encoding="utf-8"))
    if not isinstance(posts, list):
        raise ValueError(f"{url} is not a list of posts: {str(posts)[:200]}")
    d = date.fromisoformat(day)
    title = f"{d:%A}, {d:%B} {d.day}, {d.year}"
    matches = [p for p in posts if html.unescape(p["title"]["rendered"]).strip() == title]
    if len(matches) > 1:
        raise ValueError(f"{url} has {len(matches)} posts titled {title!r}")
    if not matches:
        return 0
    post = matches[0]
    # Newest line first in the post. Counted from the oldest, a line keeps its number as later lines are added above it.
    lines = [t for t in (_text(p) for p in PARAGRAPH.findall(post["content"]["rendered"])) if TIME_LIKE.match(t)][::-1]
    for n, line in enumerate(lines):
        read = LOG_LINE.fullmatch(line)
        hour, minute = (int(read[1]), int(read[2])) if read else (0, 0)
        exact = read and 1 <= hour <= 12 and minute < 60
        acted_at = f"{day}T{hour % 12 + (12 if read[3].lower() == 'p' else 0):02d}:{minute:02d}:00" if exact else None
        upsert(con, "floor_action", {"body_id": "us-senate", "source_action_id": f"{post['id']}-{n:03d}", "acted_at": acted_at,
                                     "action_code": None, "legis_num": None, "bill_id": None,
                                     "description": read[4].strip() if exact else line, "url": post["link"],
                                     "source_id": SENATE_LOG}, ("body_id", "source_action_id"))
    # Nothing is removed when a copy has fewer lines than those stored: a stale copy from the site's cache is shorter.
    return len(lines)


def _house_week(con, archive_dir, url):
    text = fetch(con, HOUSE_WEEK, url, archive_dir).path.read_text(encoding="utf-8-sig")
    if "<title>File Not Found</title>" in text:
        return 0  # the House publishes no schedule for a week it is away
    root = ET.fromstring(text)
    if root.tag != "floorschedule":
        raise ValueError(f"{url} is not a floor schedule: <{root.tag}>")
    week, listed = root.get("week-date"), []
    for category in root.findall("category"):
        for item in category.findall("floor-items/floor-item"):
            listed.append(item.get("id"))
            upsert(con, "schedule_item", {"body_id": "us-house", "source_item_id": item.get("id"), "week": week,
                                          "category": category.get("type"), "legis_num": (item.findtext("legis-num") or "").strip() or None,
                                          "bill_id": _legis(con, root.get("congress-num"), item.findtext("legis-num")),
                                          "title": (item.findtext("floor-text") or "").strip() or None,
                                          "added_at": _when(item.get("add-date")), "removed_at": _when(item.get("remove-date")),
                                          "gone_from_file": False, "source_id": HOUSE_WEEK}, ("body_id", "source_item_id"))
    # An item can also vanish from the file with no removal date; that is a removal too, at the time we noticed.
    gone = con.execute("""UPDATE schedule_item SET removed_at = to_char(now() AT TIME ZONE 'America/New_York', 'YYYY-MM-DD"T"HH24:MI:SS'),
                                                   gone_from_file = true
                          WHERE body_id = 'us-house' AND week = %s AND removed_at IS NULL AND NOT (source_item_id = ANY(%s))""",
                       (week, listed)).rowcount
    if gone:
        db.changed["schedule_item"] += gone
    return len(listed)


def load(con, archive_dir, house_day_url=HOUSE_DAY_URL, senate_days_url=SENATE_DAYS_URL, week_url=None, today=None,
         quiet_limit=QUIET_LIMIT, senate_log_url=SENATE_LOG_URL):
    """Fetch and load the four floor files. today: ISO date choosing the House week and the Gallery's post; defaults to
    the real date.

    quiet_limit: how long a source may refuse or ignore every request before the run fails.
    Returns {"house_actions": actions today, "senate_days": days in the Senate file, "schedule_items": items this week,
    "senate_log": lines in the Gallery's post for today, "refused": {source: why its file was not loaded}}. A count is None
    for a file its source refused or did not answer, which the next run asks for again. Raises RuntimeError for a source
    quiet past `quiet_limit`.
    """
    add_source(con, HOUSE_DAY, "House floor proceedings for the current day", HOUSE_DAY_URL, "public domain")
    add_source(con, SENATE_DAYS, "Senate session days", SENATE_DAYS_URL, "public domain")
    add_source(con, HOUSE_WEEK, "House weekly floor schedule", "https://docs.house.gov/floor/", "public domain")
    add_source(con, SENATE_LOG, "Senate floor log, Senate Periodical Press Gallery", "https://www.dailypress.senate.gov/",
               "public domain (a Senate office's work; the site gives no licence notice)")
    today = today or date.today().isoformat()
    week_url = week_url or house_week_url(today)
    refused = {}

    def part(source, read, url):
        """Returns what `read` gives for the file at `url`, or None when its source refused it or did not answer."""
        try:
            return read(con, archive_dir, url)
        except urllib.error.URLError as error:
            refused[source] = refusal(con, source, error, quiet_limit)
            return None

    return {"house_actions": part(HOUSE_DAY, _house_day, house_day_url),
            "senate_days": part(SENATE_DAYS, _senate_days, senate_days_url),
            "schedule_items": part(HOUSE_WEEK, _house_week, week_url),
            "senate_log": part(SENATE_LOG, partial(_senate_log, day=today), senate_log_url),
            "refused": refused}
