"""The titles of U.S. government notices, word for word, from each office's own RSS feed. All are works of the U.S. government.
White House: https://www.whitehouse.gov/copyright/  ·  State Department, its embassies and travel.state.gov: https://www.state.gov/copyright-information/  ·  War Department: https://www.war.gov/Legal-Administrative/Privacy-Security/"""
import re
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from typing import NamedTuple
from zoneinfo import ZoneInfo

from ..db import add_source, upsert
from ..fetch import CRAWLER_AGENT, QUIET_LIMIT, USER_AGENT, fetch, mark_loaded, refusal, refused_for

EASTERN = ZoneInfo("America/New_York")
DROP_AFTER = timedelta(days=1)  # a source that has refused us for this long is not asked again
# Offices that turn the collectors away (407), left out of every run by decision. One comes back once a run with
# --again shows it answers and it is taken out of this set. Each stays listed for readers with the notices already stored.
SET_ASIDE = {"official-state", "official-embassy-havana"}
DAY_ONLY = re.compile(r"\w{3}, \d{1,2} \w{3} \d{4}")
WAR = "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?Site=945&max=20&ContentType="


class Feed(NamedTuple):
    source: str  # every id starts with "official-", which is how the site knows these offices
    name: str    # as a reader sees it
    url: str
    page: str    # where a reader can go for the same news, since the feed itself is not for people
    agent: str = USER_AGENT


FEEDS = (
    Feed("official-white-house", "White House", "https://www.whitehouse.gov/news/feed/", "https://www.whitehouse.gov/news/"),
    Feed("official-war-news", "War Department news", f"{WAR}1", "https://www.war.gov/"),
    Feed("official-war-releases", "War Department releases", f"{WAR}9", "https://www.war.gov/"),
    # These two hosts refuse a name that is not in the form crawlers use.
    Feed("official-state", "State Department", "https://www.state.gov/rss-feed/press-releases/feed/", "https://www.state.gov/press-releases/", CRAWLER_AGENT),
    Feed("official-embassy-havana", "U.S. Embassy Havana", "https://cu.usembassy.gov/feed/", "https://cu.usembassy.gov/news/", CRAWLER_AGENT),
    Feed("official-travel", "State Department travel advisories", "https://travel.state.gov/_res/rss/TAsTWs.xml",
         "https://travel.state.gov/en/international-travel/travel-advisories.html"),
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


def load(con, archive_dir, feeds=FEEDS, quiet_limit=QUIET_LIMIT, again=(), set_aside=SET_ASIDE):
    """Fetch every feed and store its notices. One that leaves its feed is kept; one its office changes is changed.

    quiet_limit: how long a source may refuse or ignore every request before the run fails.
    again: sources to ask even though they were dropped, having refused us for DROP_AFTER, or are set aside.
    set_aside: sources not asked unless named in `again`.
    Returns {"notices": {source: notices in its feed, None when it was not loaded}, "refused": {source: why}, "dropped":
    [sources not asked for refusing us], "set_aside": [sources not asked by decision]}. Raises ValueError naming each feed that failed any other way, once the others are stored.
    """
    notices, refused, dropped, failed, aside = {feed.source: None for feed in feeds}, {}, [], [], []
    for feed in feeds:
        add_source(con, feed.source, feed.name, feed.page, "public domain")
    con.commit()
    for feed in feeds:
        if feed.source in set_aside and feed.source not in again:
            aside.append(feed.source)
            continue
        if feed.source not in again and refused_for(con, feed.source) >= DROP_AFTER:
            dropped.append(feed.source)
            continue
        try:
            got = fetch(con, feed.source, feed.url, archive_dir, agent=feed.agent)
            rows = _notices(got.path)
        except urllib.error.URLError as error:
            try:
                refused[feed.source] = refusal(con, feed.source, error, quiet_limit)
            except (urllib.error.HTTPError, RuntimeError) as failure:
                failed.append(f"{feed.source}: {failure}")
            continue
        except ValueError as error:
            failed.append(f"{feed.source}: {error}")
            continue
        for row in rows:
            upsert(con, "official_notice", {**row, "source_id": feed.source}, ("url",))
        mark_loaded(con, got.id)
        con.commit()
        notices[feed.source] = len(rows)
    if failed:
        raise ValueError("; ".join(failed))
    return {"notices": notices, "refused": refused, "dropped": dropped, "set_aside": aside}
