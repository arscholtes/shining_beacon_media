"""What a scheduled job must have done for its run to count. A check runs after its job exits cleanly (sbm_data/jobs.py) and
returns None when the work was done, or the words for what was not, which the run's row in job_run keeps."""
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

from .fetch import duration, refused_for
from .loaders import floor as floor_files, official as official_feeds, roll_calls

# A House roll call the floor summary named, with when it first named it. The Clerk writes "Roll Call 383" when a vote
# starts; the House numbers its roll calls from 1 again every session, so a number is matched with a stored vote of
# the same number held within a day of when the floor named it.
UNSTORED_HOUSE = """
    WITH named AS (
      SELECT (regexp_match(description, 'Roll Call (\\d+)'))[1]::int AS roll, min(acted_at::timestamp) AS named_at
      FROM floor_action WHERE body_id = 'us-house' AND description ~ 'Roll Call \\d+'
      GROUP BY 1, left(acted_at, 4))
    SELECT roll, named_at FROM named
    WHERE named_at < (now() AT TIME ZONE 'America/New_York') - %s::interval
      AND NOT EXISTS (SELECT 1 FROM vote_event v WHERE v.body_id = 'us-house' AND v.roll_number = named.roll
                      AND v.date::date BETWEEN named_at::date - 1 AND named_at::date + 1)
    ORDER BY named_at"""
HOUSE_FILE_WAIT = "15 minutes"  # while the House sits, how long its floor file may go unanswered; it has missed 26 of 8,000 requests


def votes(con, started, root, lag, asks_senate, today=None):
    """Returns what a vote run missed: a House roll call the floor named more than `lag` ago that is not stored, or a vote the
    Senate lists that the run neither stored nor asked for; None when it missed nothing.

    asks_senate: whether every run must have asked the Senate for its list (the hourly job does; the sitting job stops
    early while neither chamber sits). today: the date whose sitting Congress and session the Senate's list must be for;
    None for today."""
    missed = [f"the House floor named roll call {roll} at {named_at:%-I:%M %p %b %-d, %Y} and it is not stored"
              for roll, named_at in con.execute(UNSTORED_HOUSE, (lag,))]
    today = today or date.today()
    senate = _senate(con, started, Path(root), asks_senate, *roll_calls.sitting(today), today)
    return "; ".join(missed + ([senate] if senate else [])) or None


def _senate(con, started, root, asks_senate, congress, session, today):
    """Returns what the run missed of the Senate's list for the sitting Congress and session, or None. A list at its address
    that names another session is the Senate having none for it yet, which passes in the session's first month while we
    hold no Senate vote of the session."""
    # The nightly history job asks for past sessions' lists and may run at the same time, so only this session's list counts.
    asked = con.execute("""SELECT status, archive_path FROM fetch_log WHERE source_id = 'senate-votes' AND url LIKE %s
                           AND requested_at >= %s ORDER BY id DESC LIMIT 1""", (f"%/vote_menu_{congress}_{session}.xml", started)).fetchone()
    if not asked:
        return "it did not ask the Senate for its list of votes" if asks_senate else None
    status, path = asked
    if status not in (200, 304):
        return None  # a refusal is the loader's to count, up to fetch.QUIET_LIMIT
    menu = ET.parse(root / path).getroot()
    stored = {row[0] for row in con.execute("SELECT roll_number FROM vote_event WHERE body_id = 'us-senate' AND congress = %s AND session = %s",
                                            (congress, session))}
    says = ((menu.findtext("congress") or "").strip(), (menu.findtext("session") or "").strip())
    if says != (str(congress), str(session)):
        if roll_calls.new_session(congress, session, today) and not stored:
            return None  # as the run said under no_senate_list: no vote of the session is listed yet
        return f"the Senate's list of votes for the {congress}th Congress, session {session} is still its list for the {says[0]}th Congress, session {says[1]}"
    listed = {int(vote.findtext("vote_number")) for vote in menu.findall("votes/vote")}
    if not listed and stored:
        return f"the Senate's list of votes for the {congress}th Congress, session {session}, held no votes, and we hold {len(stored)}"
    never = [number for number in sorted(listed - stored)
             if not con.execute("SELECT 1 FROM fetch_log WHERE source_id = 'senate-votes' AND url LIKE %s",
                                (f"%/vote_{congress}_{session}_{number:05d}.xml",)).fetchone()]
    if never:
        return f"the Senate lists vote {', '.join(map(str, never))} of the {congress}th Congress, session {session}, and the run never asked for it"
    return None



def floor(con, started, root):
    """Returns why a floor run left the sitting House's day out of date: its floor file has not answered for HOUSE_FILE_WAIT;
    None while the House is out or the file answers. The Senate's floor sources refuse in bursts of up to three hours, so
    they stay the loader's to count, up to fetch.QUIET_LIMIT."""
    sits = con.execute("SELECT in_session FROM chamber_status WHERE body_id = 'us-house'").fetchone()
    if not (sits and sits[0]):
        return None
    last, recent = con.execute("SELECT max(requested_at), max(requested_at) >= now() - %s::interval FROM fetch_log"
                               " WHERE source_id = %s AND status IN (200, 304)", (HOUSE_FILE_WAIT, floor_files.HOUSE_DAY)).fetchone()
    if recent:
        return None
    since = f"{last.astimezone(official_feeds.EASTERN):%-I:%M %p %b %-d}" if last else "it was first asked"
    return f"the House is sitting and its floor file has not answered since {since}"


def official(con, started, root):
    """Returns the offices an official run no longer asks because they have refused us for official.DROP_AFTER; None when it
    asks them all. A source refusing for less is the loader's to count; one in official.SET_ASIDE is left out by decision."""
    dropped = [f"the {feed.name} has refused us for {duration(span)}, so the run no longer asks it"
               for feed in official_feeds.FEEDS
               if feed.source not in official_feeds.SET_ASIDE and (span := refused_for(con, feed.source)) >= official_feeds.DROP_AFTER]
    return "; ".join(dropped) or None
