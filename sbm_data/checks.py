"""What a scheduled job must have done for its run to count. A check runs after its job exits cleanly (sbm_data/jobs.py) and
returns None when the work was done, or the words for what was not, which the run's row in job_run keeps."""
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

from .loaders import roll_calls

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


def votes(con, started, root, lag, asks_senate, today=None):
    """Returns what a vote run missed: a House roll call the floor named more than `lag` ago that is not stored, or a vote the
    Senate lists that the run neither stored nor asked for; None when it missed nothing.

    asks_senate: whether every run must have asked the Senate for its list (the hourly job does; the sitting job stops
    early while neither chamber sits). today: the date whose sitting Congress and session the Senate's list must be for;
    None for today."""
    missed = [f"the House floor named roll call {roll} at {named_at:%-I:%M %p %b %-d, %Y} and it is not stored"
              for roll, named_at in con.execute(UNSTORED_HOUSE, (lag,))]
    senate = _senate(con, started, Path(root), asks_senate, *roll_calls.sitting(today or date.today()))
    return "; ".join(missed + ([senate] if senate else [])) or None


def _senate(con, started, root, asks_senate, congress, session):
    """Returns what the run missed of the Senate's list for the sitting Congress and session, or None."""
    # The nightly history job asks for past sessions' lists and may run at the same time, so only this session's list counts.
    asked = con.execute("""SELECT status, archive_path FROM fetch_log WHERE source_id = 'senate-votes' AND url LIKE %s
                           AND requested_at >= %s ORDER BY id DESC LIMIT 1""", (f"%/vote_menu_{congress}_{session}.xml", started)).fetchone()
    if not asked:
        return "it did not ask the Senate for its list of votes" if asks_senate else None
    status, path = asked
    if status not in (200, 304):
        return None  # a refusal is the loader's to count, up to fetch.QUIET_LIMIT
    listed = {int(vote.findtext("vote_number")) for vote in ET.parse(root / path).getroot().findall("votes/vote")}
    stored = {row[0] for row in con.execute("SELECT roll_number FROM vote_event WHERE body_id = 'us-senate' AND congress = %s AND session = %s",
                                            (congress, session))}
    if not listed and stored:
        return f"the Senate's list of votes for the {congress}th Congress, session {session}, held no votes, and we hold {len(stored)}"
    never = [number for number in sorted(listed - stored)
             if not con.execute("SELECT 1 FROM fetch_log WHERE source_id = 'senate-votes' AND url LIKE %s",
                                (f"%/vote_{congress}_{session}_{number:05d}.xml",)).fetchone()]
    if never:
        return f"the Senate lists vote {', '.join(map(str, never))} of the {congress}th Congress, session {session}, and the run never asked for it"
    return None
