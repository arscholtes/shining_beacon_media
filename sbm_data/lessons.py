"""Lessons for the Explainers page, and the passages they rest on: quotations, word for word, from our saved copies of
official documents. A lesson's facts come only from its passages; it shares the writers' voices with the article system, and
nothing else."""
import re
from datetime import datetime
from html.parser import HTMLParser
from urllib.parse import urldefrag

from psycopg.types.json import Jsonb

from .db import add_source
from .editorial import Refused
from .fetch import fetch

SOURCE = "lesson-sources"
MAX_WORDS = 400  # a lesson's longest, as the lesson writers' rules say
# The course, in order from place 1: each lesson's id, its title, and the writer whose beat fits it.
COURSE = (
    ("three-branches", "Who’s who: the three branches", "madison"),
    ("how-a-bill-is-born", "How a bill is born", "bly"),
    ("committees", "Committees: where bills die", "bly"),
    ("house-floor", "The House floor and the Rules Committee", "lincoln"),
    ("senate-floor", "The Senate floor and the filibuster", "twain"),
    ("when-the-chambers-disagree", "When the chambers disagree", "franklin"),
    ("signature-veto-override", "Signature, veto, override", "madison"),
    ("court-challenges", "How a law gets challenged in court", "madison"),
)
MARGIN_NOTE = re.compile(r"<<NOTE:.*?>>", re.S)


class _Text(HTMLParser):
    """Collects a page's text, leaving out tags and the contents of script and style blocks."""

    SKIP = {"script", "style"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self._skipping = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self._skipping += 1

    def handle_endtag(self, tag):
        if tag in self.SKIP and self._skipping:
            self._skipping -= 1

    def handle_data(self, data):
        if not self._skipping:
            self.parts.append(data)


def _spaced(text):
    """Returns text with every run of whitespace made one space."""
    return " ".join(text.split())


def copy_text(path, url):
    """Returns the words of a saved copy on one line: no tags, scripts, styles or margin notes. Raises ValueError for a
    copy that is not text."""
    try:
        raw = path.read_bytes().decode("utf-8")
    except UnicodeDecodeError as error:
        raise ValueError(f"our saved copy of {url} is not text, so it cannot be quoted") from error
    parser = _Text()
    parser.feed(MARGIN_NOTE.sub(" ", raw))
    parser.close()
    return _spaced("".join(parser.parts))


def add_passage(con, archive_dir, passage_id, label, words, url, added_by):
    """Store one quotation from an official document, having saved the document and found the words in it. Returns its
    id. Raises ValueError without a named editor, for words our copy does not hold, for a copy that is not text, and for
    an id that already holds another quotation; fetch's own URLError when the download fails."""
    if not added_by:
        raise ValueError("adding a passage needs a named editor")
    held = con.execute("SELECT label, words, url FROM passage WHERE id = %s", (passage_id,)).fetchone()
    if held == (label, words, url):
        return passage_id
    if held:
        raise ValueError(f"passage {passage_id} already holds other words or another link; give the new quotation its own id")
    add_source(con, SOURCE, "Saved copies of the official documents our lessons quote", None, "U.S. government works; kept as a record")
    copy = fetch(con, SOURCE, urldefrag(url).url, archive_dir)
    if _spaced(words) not in copy_text(copy.path, url):
        raise ValueError(f"the words are not in our saved copy of {url}")
    con.execute("INSERT INTO passage (id, label, words, url, fetch_id, added_by) VALUES (%s, %s, %s, %s, %s, %s)",
                (passage_id, label, words, url, copy.id, added_by))
    con.commit()
    return passage_id


def passages(con):
    """Returns every passage as (id, label, url, added_by), by id."""
    return con.execute("SELECT id, label, url, added_by FROM passage ORDER BY id").fetchall()


def _in_course(lesson_id):
    """Returns (place, title, writer) for a lesson in the course. Raises LookupError for any other id."""
    for place, (course_id, title, writer) in enumerate(COURSE, start=1):
        if course_id == lesson_id:
            return place, title, writer
    raise LookupError(f"no lesson {lesson_id!r} in the course")


def lesson_sheet(con, lesson_id, passage_ids):
    """Returns what a lesson writer is handed: {"lesson": {"id", "title", "place"}, "passages": [{"id", "label", "words",
    "link"}]}, the passages in the order given. Raises LookupError for a lesson not in the course or a passage not stored."""
    place, title, _ = _in_course(lesson_id)
    rows = {row[0]: row for row in con.execute("SELECT id, label, words, url FROM passage WHERE id = ANY(%s)",
                                               (list(passage_ids),))}
    missing = [passage_id for passage_id in passage_ids if passage_id not in rows]
    if missing:
        raise LookupError(f"no stored passage {', '.join(missing)}")
    return {"lesson": {"id": lesson_id, "title": title, "place": place},
            "passages": [dict(zip(("id", "label", "words", "link"), rows[passage_id])) for passage_id in passage_ids]}


def check(con, draft):
    """Returns the problems that keep a lesson draft from the editor, as sentences; an empty list passes it. It does not
    judge whether a fact is right: the editor does, with each source line beside its passage.

    A draft is {"writer", "body", "sources": [{"says", "passage"}]}."""
    if not draft.get("sources"):
        return ["The lesson has no source list."]
    cited = [line["passage"] for line in draft["sources"]]
    stored = {row[0] for row in con.execute("SELECT id FROM passage WHERE id = ANY(%s)", (cited,))}
    problems = []
    for line in draft["sources"]:
        if line["says"] not in draft["body"]:
            problems.append(f"The source line “{line['says']}” is not in the lesson word for word.")
        if line["passage"] not in stored:
            problems.append(f"The source line “{line['says']}” points at {line['passage']!r}, which is not a stored passage.")
    words = len(draft["body"].split())
    if words > MAX_WORDS:
        problems.append(f"The lesson is {words} words; a lesson is {MAX_WORDS} words or fewer.")
    return problems


def _published_on(con, lesson_id):
    """Returns the date a stored lesson was published, or None for a draft or a lesson not yet stored."""
    row = con.execute("SELECT published FROM media_item WHERE id = %s AND kind = 'explainer'", (lesson_id,)).fetchone()
    return row[0] if row else None


def store_lesson(con, draft, lesson_id):
    """Store a lesson writer's draft of one lesson in the course, or replace one not yet published. Returns its id. Raises
    Refused when the check does not pass it, ValueError for a writer the course does not name for it or a lesson already
    published, and LookupError for a lesson not in the course."""
    place, title, writer = _in_course(lesson_id)
    if draft["writer"] != writer:
        raise ValueError(f"the course has {writer} write {lesson_id}, not {draft['writer']}")
    published = _published_on(con, lesson_id)
    if published:
        raise ValueError(f"lesson {lesson_id} was published on {published}; record a correction instead")
    problems = check(con, draft)
    if problems:
        raise Refused(problems)
    con.execute("INSERT INTO media_item (id, kind, title) VALUES (%s, 'explainer', %s) ON CONFLICT (id) DO NOTHING",
                (lesson_id, title))
    con.execute("""INSERT INTO lesson (media_id, place, writer, body, draft) VALUES (%s, %s, %s, %s, %s)
                   ON CONFLICT (media_id) DO UPDATE SET body = EXCLUDED.body, draft = EXCLUDED.draft""",
                (lesson_id, place, writer, draft["body"], Jsonb(draft)))
    con.commit()
    return lesson_id


def publish_lesson(con, archive_dir, lesson_id, editor, published):
    """Publish a draft lesson under a named editor, on a date. Each document the lesson cites is saved again first, and
    the lesson is published only if every passage it cites is still in that newest copy. Raises ValueError without a named
    editor, for a lesson already published and for a passage no longer in its document; LookupError for a lesson not
    stored; fetch's own URLError when a download fails."""
    if not editor:
        raise ValueError("publishing a lesson needs a named editor")
    row = con.execute("SELECT m.published, l.draft FROM media_item m JOIN lesson l ON l.media_id = m.id WHERE m.id = %s",
                      (lesson_id,)).fetchone()
    if row is None:
        raise LookupError(f"no lesson {lesson_id!r} is stored")
    if row[0] is not None:
        raise ValueError(f"lesson {lesson_id} was published on {row[0]}; record a correction instead")
    cited = sorted({line["passage"] for line in row[1]["sources"]})
    newest = {}
    for passage_id, words, url in con.execute("SELECT id, words, url FROM passage WHERE id = ANY(%s) ORDER BY id",
                                              (cited,)).fetchall():
        page = urldefrag(url).url
        if page not in newest:
            newest[page] = copy_text(fetch(con, SOURCE, page, archive_dir).path, url)
        if _spaced(words) not in newest[page]:
            raise ValueError(f"passage {passage_id} is no longer in the newest copy of {url}, so {lesson_id} is not published")
    con.execute("UPDATE media_item SET published = %s WHERE id = %s",
                (datetime.fromisoformat(published).date().isoformat(), lesson_id))
    con.execute("UPDATE lesson SET published_by = %s WHERE media_id = %s", (editor, lesson_id))
    con.commit()


def lessons(con):
    """Returns every stored lesson as (id, place, title, writer, published date or None, published_by), in course order."""
    return con.execute("""SELECT m.id, l.place, m.title, l.writer, m.published, l.published_by
                          FROM lesson l JOIN media_item m ON m.id = l.media_id ORDER BY l.place""").fetchall()
