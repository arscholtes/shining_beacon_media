"""Lessons for the Explainers page, and the passages they rest on: quotations, word for word, from our saved copies of
official documents. Nothing here comes from the article system."""
import re
from html.parser import HTMLParser
from urllib.parse import urldefrag

from .db import add_source
from .fetch import fetch

SOURCE = "lesson-sources"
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
