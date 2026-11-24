"""Whether each chamber is sitting, what the House did on the floor today, and what the House plans this week.
Sources (public domain): live.house.gov/data/floor.json (undocumented), senate.gov floor_schedule.xml,
docs.house.gov weekly floor schedule. All times are Eastern, as published."""
import json
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta

from .. import db
from ..db import add_source, bill_for, upsert
from ..fetch import fetch

HOUSE_DAY, SENATE_DAYS, HOUSE_WEEK = "house-floor-day", "senate-floor-days", "house-floor-week"
HOUSE_DAY_URL = "https://live.house.gov/data/floor.json"
SENATE_DAYS_URL = "https://www.senate.gov/legislative/schedule/floor_schedule.xml"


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


def load(con, archive_dir, house_day_url=HOUSE_DAY_URL, senate_days_url=SENATE_DAYS_URL, week_url=None, today=None):
    """Fetch and load the three floor files. today: ISO date choosing the House week; defaults to the real date.

    Returns {"house_actions": actions today, "senate_days": days in the Senate file, "schedule_items": items this week}.
    """
    add_source(con, HOUSE_DAY, "House floor proceedings for the current day", HOUSE_DAY_URL, "public domain")
    add_source(con, SENATE_DAYS, "Senate session days", SENATE_DAYS_URL, "public domain")
    add_source(con, HOUSE_WEEK, "House weekly floor schedule", "https://docs.house.gov/floor/", "public domain")
    week_url = week_url or house_week_url(today or date.today().isoformat())
    return {"house_actions": _house_day(con, archive_dir, house_day_url),
            "senate_days": _senate_days(con, archive_dir, senate_days_url),
            "schedule_items": _house_week(con, archive_dir, week_url)}
