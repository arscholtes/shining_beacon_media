"""What goes into an episode's upload to YouTube: its title, its description with chapters, every source and the
corrections promise, and its thumbnail, taken from the episode's Thumbnail page. YouTube's limits are from its help pages:
titles and descriptions (answer 57407), chapters (answer 9884579), thumbnails (answer 72431)."""
import re
import subprocess
from urllib.parse import urlencode

from .editorial import episode_sources

TITLE_MAX, DESCRIPTION_MAX = 100, 5000  # YouTube's limits, in characters
MIN_CHAPTERS, MIN_CHAPTER_SECONDS = 3, 10  # YouTube makes chapters only from at least three stamps, each chapter 10 seconds or more
CORRECTIONS = "Got something wrong? Tell us. Corrections are posted with the episode and read on the next one."  # the end card's words
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
MARK = re.compile(r"^\s*(?P<segment>[^=]+?)\s*=\s*(?P<time>(?:\d+:)?\d{1,2}:\d{2})\s*$")


def _episode(con, media_id):
    """Returns (title, dek, question, show name, show id, bill identifier) for an episode, or raises when there is none."""
    row = con.execute("""SELECT m.title, m.dek, e.question, s.name, e.show_id, b.identifier
                         FROM media_item m JOIN episode e ON e.media_id = m.id JOIN show s ON s.id = e.show_id
                         JOIN bill b ON b.id = e.bill_id WHERE m.id = %s""", (media_id,)).fetchone()
    if row is None:
        raise ValueError(f"no episode {media_id}")
    return row


def title(con, media_id):
    """Returns the video's title: "<show>: <episode title> (<bill>)". Raises over YouTube's 100 characters."""
    name, _, _, show, _, bill = _episode(con, media_id)
    text = f"{show}: {name} ({bill})"
    if len(text) > TITLE_MAX:
        raise ValueError(f"the title runs {len(text)} characters; YouTube allows {TITLE_MAX}: shorten the episode's title")
    return text


def _seconds(stamp):
    parts = [int(p) for p in stamp.split(":")]
    return sum(value * 60 ** power for power, value in enumerate(reversed(parts)))


def stamp(seconds):
    """Returns a time as YouTube writes it: 0:00, 12:10, 1:01:30."""
    hours, rest = divmod(seconds, 3600)
    minutes, secs = divmod(rest, 60)
    return f"{hours}:{minutes:02d}:{secs:02d}" if hours else f"{minutes}:{secs:02d}"


def chapters(con, media_id, marks):
    """Returns [(seconds, segment)] from the edit's marks, "The Question=0:00, Bill Breakdown=2:05, ...".

    Raises unless they are the show's segments in rundown order, start at 0:00, number at least three, and each runs at
    least 10 seconds: the chapters YouTube accepts."""
    show_id = _episode(con, media_id)[4]
    rundown = [r[0] for r in con.execute("SELECT name FROM show_segment WHERE show_id = %s ORDER BY position", (show_id,))]
    found = []
    for part in marks.split(","):
        match = MARK.match(part)
        if not match:
            raise ValueError(f"cannot read the mark {part.strip()!r}: write it as Segment=m:ss")
        if match["segment"] not in rundown:
            raise ValueError(f"{match['segment']!r} is not a segment of this show")
        found.append((_seconds(match["time"]), match["segment"]))
    if len(found) < MIN_CHAPTERS:
        raise ValueError(f"YouTube needs at least three chapters; these marks give {len(found)}")
    if found[0][0] != 0:
        raise ValueError("YouTube's first chapter starts at 0:00")
    if [rundown.index(name) for _, name in found] != sorted(rundown.index(name) for _, name in found):
        raise ValueError("the segments are not in rundown order")
    for (start, name), (after, _) in zip(found, found[1:]):
        if after - start < MIN_CHAPTER_SECONDS:
            raise ValueError(f"{name} runs {after - start} seconds; YouTube's chapters run at least 10 seconds")
    return found


def description(con, media_id, marks):
    """Returns the video's description: the question, the episode's line, its chapters, every source in rundown order, and
    the corrections promise. Raises over YouTube's 5,000 characters."""
    _, dek, question, _, _, _ = _episode(con, media_id)
    lines = [question] + ([dek] if dek else [])
    lines += ["", "Chapters"] + [f"{stamp(start)} {name}" for start, name in chapters(con, media_id, marks)]
    lines += ["", "Sources"] + [f"{s['title']}, {s['publisher']}{', ' + s['dated'] if s['dated'] else ''}: {s['url']}"
                                for s in episode_sources(con, media_id)]
    text = "\n".join(lines + ["", CORRECTIONS])
    if len(text) > DESCRIPTION_MAX:
        raise ValueError(f"the description runs {len(text):,} characters; YouTube allows 5,000")
    return text


def thumbnail_command(site, media_id, out):
    """Returns the command that has headless Chrome take the episode's thumbnail: its 1280 by 720 page drawn three times
    over, at YouTube's recommended 3840 by 2160."""
    page = f"{site}/broadcast/yea-or-nay/thumb?{urlencode({'episode': media_id})}"
    return [CHROME, "--headless=new", "--hide-scrollbars", "--virtual-time-budget=5000", "--window-size=1280,720",
            "--force-device-scale-factor=3", f"--screenshot={out}", page]


def take_thumbnail(site, media_id, out):
    """Take the thumbnail into out, raising when Chrome fails."""
    subprocess.run(thumbnail_command(site, media_id, out), check=True, capture_output=True)
