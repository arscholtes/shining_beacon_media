"""Backstage, the studio crew's daily story: the check every strip passes, and its store.

A week file is {"writer", "strips": [...]}. A strip is {"date": "2026-11-02", "show": the show whose studio it is in, "time":
"9:59 a.m." or left out, "today": the day's facts in a line, "facts": [{"says", "from": the page of the site it is on, or
an official one off it}],
"lines": [{"who": a cast id or "becs", "says" or "does"}]}. A line may also give "to": someone else in the strip it is said to;
"reacts": [{"who", "how"}], how at most two of the others in it take it, each "how" one of web/lib/reactions.json, the reactions
the studio can draw; and "cut": true, for a spoken line the next one cuts off, which ends on "—". The cast is web/lib/crew.json,
the site's own roster.

A file with a strip for every day of a week has one in every studio. A show may sit the week out, when it is covering a war or a
death: "sits_out": {show: why}. A file with fewer days adds or replaces days and is not held to that. "so_far": {show: two or
three sentences on what has happened in its studio before this week} is stored and approved with the week.

`check` is plain code and no model. It cannot tell whether a joke is mean, or whether a time said in dialogue is right. A strip
is shown once a named editor approves it, or once it posts by itself, which its row records in place of a name."""
import json
import re
from datetime import date, timedelta
from pathlib import Path

from psycopg.types.json import Jsonb

from .writers import COMMON_NAMES, capitalised_runs

CREW = json.loads((Path(__file__).resolve().parent.parent / "web" / "lib" / "crew.json").read_text())
CAST = {person["id"] for person in CREW} | {"becs"}
REACTIONS = json.loads((Path(__file__).resolve().parent.parent / "web" / "lib" / "reactions.json").read_text())
MAX_REACTIONS = 2  # more than two people reacting to one line is a crowd the studio can't frame
SHOWS = ("yea-or-nay", "the-whip-count", "faithfully-executed", "so-ordered", "the-several-states", "among-nations", "in-congress-assembled")
YOUTUBE_ID = re.compile(r"[A-Za-z0-9_-]{11}")
MAX_SO_FAR = 400  # the story so far, in its card
MIN_LINES, MAX_LINES, MAX_CHARS = 5, 9, 160  # a strip's bubbles, and the longest line that fits one

# Where a fact may come from: a page of the site, "/floor", or a federal government address when the site doesn't carry it.
SOURCE = re.compile(r"/(?![/\\])|https://(?:[a-z0-9-]+\.)*[a-z0-9-]+\.gov(?:/|$)")

# Not joked about, whatever the day's news. The list is a net, not a judge: it stops the plain cases before a person reads.
OFF_LIMITS = re.compile(r"\b(wars?|kill(s|ed|ing)?|dead|deaths?|die[ds]?|dying|murder\w*|shootings?|guns?|bomb\w*|attack\w*|terror\w*|"
                        r"hostages?|illness\w*|sick\w*|diseases?|cancer|virus\w*|disasters?|hurricanes?|tornado\w*|earthquakes?|wildfires?|flood\w*|"
                        r"crimes?|criminals?|arrest\w*|prisons?|jails?|rape\w*|abus\w*|assault\w*|suicid\w*|overdos\w*|"
                        r"races?|racis\w*|religio\w*|gay|lesbian|transgender|fat|ugly|stupid|idiot\w*|dumb)\b", re.IGNORECASE)
PARTIES = re.compile(r"\b(democrat\w*|republicans?|gop|dems|liberals?|conservatives?|maga|left-?wing\w*|right-?wing\w*|socialists?|leftists?)\b", re.IGNORECASE)
# Capitalised words of the story's own, besides the cast's names.
STORY_WORDS = {"Becs", "Clerk", "Speaker", "Chair", "Operation", "Gavel", "Season", "ON", "AIR", "OK", "New", "York", "Backstage", "Studio"}


class Refused(ValueError):
    """A week the check does not pass. `problems` holds each reason as a sentence."""

    def __init__(self, problems):
        super().__init__("the check refuses this week: " + " ".join(problems))
        self.problems = problems


def _is_date(text):
    try:
        return date.fromisoformat(text).isoformat() == text
    except (TypeError, ValueError):
        return False


def _shape(strip):
    """Returns what is missing or out of range in a strip, as sentences."""
    problems, lines = [], strip.get("lines") or []
    if not _is_date(strip.get("date")):
        problems.append(f"{strip.get('date')!r} is not a date like 2026-11-02.")
    if strip.get("show") not in SHOWS:
        problems.append(f"{strip.get('show')} is not one of the seven shows.")
    if not strip.get("today"):
        problems.append("The line saying what today is, `today`, is missing.")
    if not MIN_LINES <= len(lines) <= MAX_LINES:
        problems.append(f"It has {len(lines)} lines; a strip has {MIN_LINES} to {MAX_LINES}.")
    for fact in strip.get("facts") or []:
        if not fact.get("says") or not SOURCE.match(str(fact.get("from", ""))):
            problems.append(f"The fact {fact.get('says')!r} does not say where it is from: a page of the site, or an official one at a .gov address.")
    for n, line in enumerate(lines, start=1):
        if line.get("who") not in CAST:
            problems.append(f"Line {n}: {line.get('who')} is not in the cast.")
        if bool(line.get("says")) == bool(line.get("does")):
            problems.append(f"Line {n} is one thing: someone says or does it.")
        elif len(line.get("says") or line["does"]) > MAX_CHARS:
            problems.append(f"Line {n} runs over {MAX_CHARS} characters, more than a bubble holds.")
        problems += _talk(n, line, lines)
    return problems


def _talk(n, line, lines):
    """Returns what is wrong with who line n is said to, how the others take it, and whether it is cut off, as sentences."""
    problems, here, who = [], {other.get("who") for other in lines}, line.get("who")
    if "to" in line:
        if line["to"] == who:
            problems.append(f"Line {n} is said to {who}, who is saying it: nobody talks to themselves.")
        elif line["to"] not in here:
            problems.append(f"Line {n} is said to {line['to']}, and {line['to']} is not in this strip.")
    if "reacts" in line:
        reacts = line["reacts"]
        if not isinstance(reacts, list) or not all(isinstance(r, dict) and r.get("who") and r.get("how") for r in reacts):
            return problems + [f'Line {n}: `reacts` is a list of who reacts and how, like [{{"who": "walt", "how": "nods"}}].']
        if len(reacts) > MAX_REACTIONS:
            problems.append(f"Line {n} has {len(reacts)} reactions; a line has at most {MAX_REACTIONS}.")
        for r in reacts:
            if r["how"] not in REACTIONS:
                problems.append(f"Line {n}: {r['how']} is not a reaction the studio can draw, which are: {', '.join(REACTIONS)}.")
            if r["who"] == who:
                problems.append(f"Line {n}: {who} reacts to their own line.")
            elif r["who"] not in here:
                problems.append(f"Line {n}: {r['who']} reacts, and {r['who']} is not in this strip.")
    if line.get("cut"):
        if "says" not in line:
            problems.append(f"Line {n} is cut off, and only a spoken line can be cut.")
        elif not line["says"].endswith("—"):
            problems.append(f"Line {n} is cut off, so it ends on “—”.")
        if n == len(lines):
            problems.append(f"Line {n} is cut off, and it is the last line, so nobody cuts in.")
    return problems


def _names(text, facts):
    """Returns each name in the text that is neither the crew's, the calendar's nor in the day's facts."""
    known = set(COMMON_NAMES) | STORY_WORDS | {word for person in CREW for word in person["full"].split()}
    known |= set(re.findall(r"[A-Za-z]+", " ".join(fact["says"] for fact in facts)))
    found = []
    # In dialogue a sentence also opens after a pause, a dash or a stage direction.
    for run, opens in capitalised_runs(re.sub(r"[…—()]+", ". ", text)):
        named = run[1:] if opens and run[0] not in known else run
        if any(re.sub(r"[’'].*$", "", word) not in known for word in named):
            found.append(" ".join(run))
    return found


def _wording(where, text, facts):
    """Returns what is wrong with the words of a line or of the story so far; each problem opens with where they are."""
    problems = []
    if hit := OFF_LIMITS.search(text):
        problems.append(f"{where} says “{hit.group()}”, which is off limits.")
    if hit := PARTIES.search(text):
        problems.append(f"{where} says “{hit.group()}”: the crew never names a party.")
    return problems + [f"{where} names {name}, who is not in the cast or the day's facts." for name in _names(text, facts)]


def check(strip):
    """Returns the problems that keep a strip from an editor's desk, as sentences; an empty list passes it."""
    problems = _shape(strip)
    if problems:
        return problems
    return [problem for n, line in enumerate(strip["lines"], start=1) for problem in _wording(f"Line {n}", line.get("says") or line["does"], strip.get("facts") or [])]


def _monday(day):
    """Returns the Monday of a day's week, both as YYYY-MM-DD."""
    day = date.fromisoformat(day)
    return (day - timedelta(days=day.weekday())).isoformat()


def is_whole_week(week):
    """Returns whether a week file has a strip for every day of one week, which is when it must have one in every studio."""
    days = {strip.get("date") for strip in week["strips"] if _is_date(strip.get("date"))}
    return len(days) == 7 and len({_monday(day) for day in days}) == 1


def _studios_left_out(week):
    """Returns what is wrong with the shows a week has no strip for."""
    used, out = {strip.get("show") for strip in week["strips"]}, week.get("sits_out") or {}
    problems = [f"{show} sits the week out, and it is not one of the seven shows." for show in out if show not in SHOWS]
    problems += [f"{show} sits the week out, and it has a strip." for show in out if show in used]
    problems += [f"{show} sits the week out without saying why." for show, why in out.items() if not why]
    if is_whole_week(week):
        problems += [f"{show} has no strip this week. Give it one, or say why it sits the week out in `sits_out`." for show in SHOWS if show not in used and show not in out]
    return problems


def _so_far_problems(week):
    """Returns what is wrong with the story so far in each studio."""
    words, facts = week.get("so_far") or {}, [fact for strip in week["strips"] for fact in strip.get("facts") or [] if fact.get("says")]
    if not words:
        return []
    if len({_monday(strip["date"]) for strip in week["strips"] if _is_date(strip.get("date"))}) != 1:
        return ["The story so far belongs to one week, and these strips are not all in one week."]
    problems = []
    for show, text in words.items():
        where = f"The story so far in {show}"
        if show not in SHOWS:
            problems.append(f"{where}: that is not one of the seven shows.")
        elif not text:
            problems.append(f"{where} is empty.")
        elif len(text) > MAX_SO_FAR:
            problems.append(f"{where} runs over {MAX_SO_FAR} characters, more than its card holds.")
        else:
            problems += _wording(where, text, facts)
    return problems


def problems_in(week):
    """Returns every problem in a week file: each strip's, starting with its date, then the week's own."""
    days = [strip.get("date") for strip in week["strips"]]
    twice = sorted({day for day in days if days.count(day) > 1}, key=str)
    return ([f"{day}: there are two strips for this day." for day in twice]
            + [f"{strip.get('date')}: {problem}" for strip in week["strips"] for problem in check(strip)]
            + _studios_left_out(week) + _so_far_problems(week))


def store(con, week):
    """Store a week's strips and its stories so far, unapproved, replacing any draft of the same. Returns the strips' dates. Raises
    Refused, with nothing stored, when the check does not pass it all, and ValueError when a strip or a story is already approved."""
    if not week.get("writer"):
        raise ValueError("a week names its writer")
    problems = problems_in(week)
    if problems:
        raise Refused(problems)
    days = [strip["date"] for strip in week["strips"]]
    approved = con.execute("SELECT strip_date, approved_by FROM backstage_strip WHERE strip_date = ANY(%s) AND approved_by IS NOT NULL", (days,)).fetchone()
    if approved:
        raise ValueError(f"the strip for {approved[0]} was approved by {approved[1]}; withdraw it first")
    words = week.get("so_far") or {}
    monday = _monday(days[0])
    told = con.execute("SELECT show_id, approved_by FROM backstage_so_far WHERE week = %s AND show_id = ANY(%s) AND approved_by IS NOT NULL", (monday, list(words))).fetchone()
    if told:
        raise ValueError(f"the story so far in {told[0]} was approved by {told[1]}; withdraw it first")
    for strip in week["strips"]:
        con.execute("""INSERT INTO backstage_strip (strip_date, show_id, clock, today, lines, facts, writer) VALUES (%s, %s, %s, %s, %s, %s, %s)
                       ON CONFLICT (strip_date) DO UPDATE SET show_id = EXCLUDED.show_id, clock = EXCLUDED.clock, today = EXCLUDED.today,
                         lines = EXCLUDED.lines, facts = EXCLUDED.facts, writer = EXCLUDED.writer, stored_at = now(), youtube_id = NULL""",
                    (strip["date"], strip["show"], strip.get("time"), strip["today"], Jsonb(strip["lines"]), Jsonb(strip.get("facts") or []), week["writer"]))
    for show, text in words.items():
        con.execute("""INSERT INTO backstage_so_far (show_id, week, words, writer) VALUES (%s, %s, %s, %s)
                       ON CONFLICT (show_id, week) DO UPDATE SET words = EXCLUDED.words, writer = EXCLUDED.writer, stored_at = now()""", (show, monday, text, week["writer"]))
    con.commit()
    return days


def approve(con, monday, editor):
    """Approve the stored strips of the week that starts on a Monday, and its stories so far, under a named editor. Returns the
    strips' dates. Each strip shows on the site from its own date, and the stories from the Monday."""
    if not editor:
        raise ValueError("approving a week needs a named editor")
    start = date.fromisoformat(monday)
    if start.weekday() != 0:
        raise ValueError(f"{monday} is not a Monday")
    rows = con.execute("""UPDATE backstage_strip SET approved_by = %s, approved_at = now(), stopped_at = NULL
                          WHERE strip_date BETWEEN %s AND %s AND approved_by IS NULL RETURNING strip_date""",
                       (editor, monday, (start + timedelta(days=6)).isoformat())).fetchall()
    told = con.execute("UPDATE backstage_so_far SET approved_by = %s, approved_at = now() WHERE week = %s AND approved_by IS NULL", (editor, monday)).rowcount
    if not rows and not told:
        raise LookupError(f"nothing waits for approval in the week of {monday}")
    con.commit()
    return sorted(day for (day,) in rows)


AUTOMATIC = "published automatically"
STOPPED = "stopped"  # what the list says of a day a person stopped


def post(con, day):
    """Put one day's stored draft on the site with nobody's approval, and record that. Raises ValueError when a person stopped that day,
    and LookupError when no draft waits for it."""
    changed = con.execute("UPDATE backstage_strip SET approved_by = %s, approved_at = now() WHERE strip_date = %s AND approved_by IS NULL AND stopped_at IS NULL", (AUTOMATIC, day)).rowcount
    if changed == 0:
        if con.execute("SELECT 1 FROM backstage_strip WHERE strip_date = %s AND stopped_at IS NOT NULL", (day,)).fetchone():
            raise ValueError(f"{day} was stopped by a person, so it does not post by itself")
        raise LookupError(f"no draft waits for {day}")
    con.commit()


def withdraw(con, day):
    """Stop a day's strip: take it off the site if it is up, and keep it from posting by itself. Only a person's approval brings it back."""
    if con.execute("UPDATE backstage_strip SET approved_by = NULL, approved_at = NULL, stopped_at = now() WHERE strip_date = %s", (day,)).rowcount == 0:
        raise LookupError(f"no strip is stored for {day}")
    con.commit()


def add_video(con, day, youtube_id):
    """Give an approved strip the YouTube video of its skit, in place of any it had. The site shows it from the strip's own day."""
    if not YOUTUBE_ID.fullmatch(youtube_id):
        raise ValueError(f"{youtube_id!r} is not a YouTube video id, which is 11 letters, digits, - or _")
    if con.execute("UPDATE backstage_strip SET youtube_id = %s WHERE strip_date = %s AND approved_by IS NOT NULL", (youtube_id, day)).rowcount == 0:
        raise LookupError(f"no approved strip for {day}")
    con.commit()


def withdraw_so_far(con, monday, show):
    """Take a week's story so far in one studio off the site. It becomes a draft again, and the page goes back to the week before's."""
    if con.execute("UPDATE backstage_so_far SET approved_by = NULL, approved_at = NULL WHERE week = %s AND show_id = %s", (monday, show)).rowcount == 0:
        raise LookupError(f"no story so far in {show} for the week of {monday}")
    con.commit()


def so_far(con, monday):
    """Returns a week's stories so far as (show, words, approved_by or None), by show."""
    return con.execute("SELECT show_id, words, approved_by FROM backstage_so_far WHERE week = %s ORDER BY show_id", (monday,)).fetchall()


def strips(con):
    """Returns every strip as (date, show, writer, who approved it), in order. A strip a person stopped says STOPPED there; a draft, None."""
    return con.execute("""SELECT strip_date, show_id, writer, coalesce(approved_by, CASE WHEN stopped_at IS NOT NULL THEN %s END)
                          FROM backstage_strip ORDER BY strip_date""", (STOPPED,)).fetchall()
