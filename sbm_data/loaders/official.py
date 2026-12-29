"""The titles of U.S. government notices, word for word, from each office's own RSS feed. All are works of the U.S. government.
White House: https://www.whitehouse.gov/copyright/  ·  State Department, its embassies and travel.state.gov: https://www.state.gov/copyright-information/  ·  War Department: https://www.war.gov/Legal-Administrative/Privacy-Security/"""
import re
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from typing import NamedTuple
from zoneinfo import ZoneInfo

from ..db import add_source, upsert
from ..fetch import CRAWLER_AGENT, QUIET_LIMIT, USER_AGENT, fetch, mark_loaded, refusal

EASTERN = ZoneInfo("America/New_York")
DAY_ONLY = re.compile(r"\w{3}, \d{1,2} \w{3} \d{4}")
WAR = "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?Site=945&max=20&ContentType="


class Feed(NamedTuple):
    source: str  # every id starts with "official-", which is how the site knows these offices
    name: str    # as a reader sees it
    url: str
    agent: str = USER_AGENT


FEEDS = (
    Feed("official-white-house", "White House", "https://www.whitehouse.gov/news/feed/"),
    Feed("official-war-news", "War Department news", f"{WAR}1"),
    Feed("official-war-releases", "War Department releases", f"{WAR}9"),
    # These two hosts refuse a name that is not in the form crawlers use.
    Feed("official-state", "State Department", "https://www.state.gov/rss-feed/press-releases/feed/", CRAWLER_AGENT),
    Feed("official-embassy-havana", "U.S. Embassy Havana", "https://cu.usembassy.gov/feed/", CRAWLER_AGENT),
    Feed("official-travel", "State Department travel advisories", "https://travel.state.gov/_res/rss/TAsTWs.xml"),
)


def _when(published):
    """Returns a feed's date as (day, clock) in Eastern time; clock is None when the feed gives only the day."""
    if DAY_ONLY.fullmatch(published):
        return datetime.strptime(published, "%a, %d %b %Y").date().isoformat(), None
    moment = parsedate_to_datetime(published).astimezone(EASTERN)
    return moment.date().isoformat(), moment.strftime("%H:%M")


def _notices(path):
    """Returns the feed's notices as rows. Raises ValueError for a file that is not a feed, or a notice with no title, web link or date."""
    try:
        items = ET.parse(path).getroot().findall("channel/item")
    except ET.ParseError as error:
        raise ValueError(f"not a feed: {error}") from error
    if not items:
        raise ValueError("no notices in it")
    rows = []
    for item in items:
        title, url, published = (" ".join((item.findtext(tag) or "").split()) for tag in ("title", "link", "pubDate"))
        if not title or not url.startswith("https://") or not published:
            raise ValueError(f"a notice without a title, a web link or a date: {title or url or 'empty'}")
        day, clock = _when(published)
        rows.append({"url": url, "title": title, "day": day, "clock": clock})
    return rows


def load(con, archive_dir, feeds=FEEDS, quiet_limit=QUIET_LIMIT):
    """Fetch every feed and store its notices. One that leaves its feed is kept; one its office changes is changed.

    quiet_limit: how long a source may refuse or ignore every request before the run fails.
    Returns {"notices": {source: notices in its feed, None when it was not loaded}, "refused": {source: why}}. Raises
    ValueError naming each feed that answered with something unreadable, once the others are stored.
    """
    notices, refused, unreadable = {}, {}, []
    for feed in feeds:
        add_source(con, feed.source, feed.name, feed.url, "public domain")
        notices[feed.source] = None
        try:
            got = fetch(con, feed.source, feed.url, archive_dir, agent=feed.agent)
            rows = _notices(got.path)
        except urllib.error.URLError as error:
            refused[feed.source] = refusal(con, feed.source, error, quiet_limit)
            continue
        except ValueError as error:
            unreadable.append(f"{feed.source}: {error}")
            continue
        for row in rows:
            upsert(con, "official_notice", {**row, "source_id": feed.source}, ("url",))
        mark_loaded(con, got.id)
        con.commit()
        notices[feed.source] = len(rows)
    if unreadable:
        raise ValueError("; ".join(unreadable))
    return {"notices": notices, "refused": refused}
