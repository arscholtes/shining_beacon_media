"""Loads every open source into the store. Safe to run again: unchanged rows are not rewritten."""
import time
from collections import Counter
from datetime import date

from . import db
from .loaders import congress_legislators, congress_watch, federal_structure, geo, openstates_people, territories

LARGE_REMOVAL = 0.01  # a table that loses more than this share of its rows in one build is named for a person to look at


def run(con, sources, congress_watch_file=None, today=None):
    """Load all sources found under `sources` into `con`.

    congress_watch_file: path to the 120th Congress roster, or None to leave it out.
    today: ISO date used to decide which terms are current; defaults to the real date.
    Returns {"steps": {name: (loader result, seconds)}, "changed": Counter of rows written per table,
    "removed": Counter of rows removed per table, each also counted in "changed"}.
    """
    today = today or date.today().isoformat()
    steps = [
        ("geography", lambda: geo.load(con, sources / "fips.csv")),
        ("federal structure", lambda: federal_structure.load(con)),
        ("territories", lambda: territories.load(con)),
        ("Congress since 1789 + presidents", lambda: congress_legislators.load(con, sources / "congress-legislators", today)),
    ]
    steps.append(("states, DC, PR + mayors", lambda: openstates_people.load(con, sources / "people", today)))
    steps.append(("contacts no source gives", lambda: _sourceless_contacts(con)))
    if congress_watch_file:
        # Last: the roster looks for members-elect among the people every other source gave us.
        steps.append(("120th Congress roster", lambda: congress_watch.load(con, congress_watch_file, today)))

    db.changed.clear()
    db.removed.clear()
    results = {}
    for name, load in steps:
        started = time.time()
        results[name] = (load(), time.time() - started)
    return {"steps": results, "changed": Counter(db.changed), "removed": Counter(db.removed)}


def large_removals(removed, remaining):
    """Returns (table, rows removed, rows held before) for each table that lost more than LARGE_REMOVAL of its rows.

    removed: rows removed per table; remaining: rows each of those tables holds after the build.
    """
    named = []
    for table, n in sorted(removed.items()):
        before = remaining[table] + n
        if n > LARGE_REMOVAL * before:
            named.append((table, n, before))
    return named


def _sourceless_contacts(con):
    """Removes the contacts no source gave, such as ones stored before contacts recorded their source. Returns how many."""
    rows = con.execute("SELECT person_id, kind, value, note FROM contact WHERE source_id IS NULL").fetchall()
    return db.remove(con, "contact", db.CONTACT_KEY, rows)

