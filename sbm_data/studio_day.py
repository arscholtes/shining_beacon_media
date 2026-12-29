"""The studio's day, for the writer of the next morning's Backstage strip: a few facts from the record, whose turn it is, who is in,
and the story so far. Only what is listed here reaches the writer, so nothing else can reach the strip."""
import re
from datetime import date, datetime, timedelta

from . import backstage

FLOOR = "/floor"  # the page every fact about a chamber is on
CHAMBERS = (("us-house", "The House", "the House"), ("us-senate", "The Senate", "the Senate"))
STORY_DAYS = 10  # how many earlier strips the writer sees
# Words of war that a strip's own check lets by, because a crew strikes a set. In a video's title they mean the other thing.
WAR = re.compile(r"\b(strikes?|struck|airstrikes?|missiles?|drones?|troops?|invasion|invad\w*|hostilit\w*|combat|military|armed|casualt\w*|fallen)\b", re.I)


def _clock(moment):
    """Returns a time the way the site says it: noon, 3 p.m., 10:30 a.m."""
    if (moment.hour, moment.minute) == (12, 0):
        return "noon"
    return f"{moment.hour % 12 or 12}{f':{moment.minute:02d}' if moment.minute else ''} {'a.m.' if moment.hour < 12 else 'p.m.'}"


def facts(con, day):
    """Returns the day's facts, each with the page of the site it is on: videos that went up, recorded votes, and when each chamber is back.
    A video about something nobody jokes about is left out: by its title, or because its bill belongs to a story about a war."""
    weekday = f"{date.fromisoformat(day):%A}"
    found = [{"says": f"On {weekday} {show} put up a new video, “{title}”.", "from": f"/shows/{show_id}"} for show_id, show, title in con.execute(
        """SELECT s.id, s.name, m.title FROM media_item m JOIN episode e ON e.media_id = m.id JOIN show s ON s.id = e.show_id
           WHERE m.published = %s AND NOT EXISTS (SELECT 1 FROM topic_bill b JOIN topic_fact f ON f.topic_id = b.topic_id
                                                  WHERE b.bill_id = e.bill_id AND f.war_powers_step IS NOT NULL AND f.withdrawn_at IS NULL)
           ORDER BY m.id""", (day,)) if not (backstage.OFF_LIMITS.search(title) or WAR.search(title))]
    votes = dict(con.execute("SELECT body_id, count(*) FROM vote_event WHERE date = %s GROUP BY body_id", (day,)))
    found += [{"says": f"On {weekday} {name} took {votes[body]} recorded vote{'' if votes[body] == 1 else 's'}.", "from": FLOOR} for body, _, name in CHAMBERS if body in votes]
    back = {body: (at, pro_forma) for body, at, pro_forma in con.execute("SELECT body_id, next_convene_at, next_is_pro_forma FROM chamber_status WHERE next_convene_at > %(day)s AND left(convened_at, 10) <= %(day)s", {"day": day})}
    for body, name, _ in CHAMBERS:
        if body in back:
            moment = datetime.fromisoformat(back[body][0])
            when = f"{moment:%A}" if (moment.date() - date.fromisoformat(day)).days < 7 else f"{moment:%B} {moment.day}"
            says = f"{name} is back {when} at {_clock(moment)}{', for a pro forma session' if back[body][1] else ''}"
            found.append({"says": says if says.endswith(".") else says + ".", "from": FLOOR})
    return found


def turn(con, day):
    """Returns the show whose studio has waited longest for a strip before a day; one that never had any goes first."""
    last = dict(con.execute("SELECT show_id, max(strip_date) FROM backstage_strip WHERE strip_date < %s GROUP BY show_id", (day,)))
    return min(backstage.SHOWS, key=lambda show: last.get(show, ""))


def brief(con, day):
    """Returns all the writer is given for the strip of the morning after a day."""
    morning = date.fromisoformat(day) + timedelta(days=1)
    people = [{key: person[key] for key in ("id", "name", "job", "about") if key in person} for person in backstage.CREW if morning.isoweekday() % 7 not in person["off"]]
    story = con.execute("SELECT strip_date, show_id, lines FROM backstage_strip WHERE strip_date <= %s ORDER BY strip_date DESC LIMIT %s", (day, STORY_DAYS)).fetchall()
    return {"date": morning.isoformat(), "about": day, "show": turn(con, morning.isoformat()), "facts": facts(con, day),
            "people": people + [{"id": "becs", "name": "Becs", "job": "Host", "about": "A ball of light, and an AI. Warm and a little wry, exact, and no opinions."}],
            "story": [{"date": at, "show": show, "lines": lines} for at, show, lines in reversed(story)]}
