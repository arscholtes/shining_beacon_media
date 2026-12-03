"""What Shining Beacon's own people write: proposals awaiting review, approved stated positions, corrections, and notes
on odd parts of the record for a person to close. Nothing a tool or an agent proposes is published until a named reviewer
approves it."""
from datetime import date

from psycopg.types.json import Jsonb

from .db import add_source
from .fetch import fetch

SOURCE = "editorial-sources"
POSITIONS = ("yea", "nay", "leaning_yea", "leaning_nay", "undecided")
SCOPES = ("passage", "cloture", "amendment", "nomination")
SAVED_COPY = "(SELECT max(f.id) FROM public_record.fetch_log f WHERE f.url = ve.url AND f.status = 200)"  # our copy of a vote's file
# Each rule finds one kind of oddity the loaders keep as published, and selects (key, source_url, source_fetch_id, proposed)
# for one note. The key never changes for the same oddity, so finding it again notes nothing new.
ODDITIES = {
    "totals_differ": f"""SELECT 'totals_differ:' || ve.id, ve.url, {SAVED_COPY},
        jsonb_build_object('what', 'The file''s own totals differ from its member rows. Both are kept: the rows in the totals columns, the file''s in stated_totals.',
                           'vote_event_id', ve.id, 'stated_totals', ve.stated_totals)
        FROM public_record.vote_event ve WHERE ve.stated_totals IS NOT NULL AND ve.source_id <> 'voteview'""",
    # One Voteview file holds a whole Congress and chamber, so its differing counts are one note.
    "voteview_counts_differ": """SELECT 'voteview_counts_differ:' || ve.congress || ':' || ve.body_id, min(ve.url), NULL::bigint,
        jsonb_build_object('what', 'Voteview''s own yea and nay counts differ from its member rows on these roll calls. Both are kept.',
                           'congress', ve.congress, 'body_id', ve.body_id, 'vote_event_ids', jsonb_agg(ve.id ORDER BY ve.id))
        FROM public_record.vote_event ve WHERE ve.stated_totals IS NOT NULL AND ve.source_id = 'voteview'
        GROUP BY ve.congress, ve.body_id""",
    "listed_voter": """SELECT 'listed_voter:' || lv.scheme || ':' || lv.value, NULL, NULL::bigint,
        jsonb_build_object('what', 'A source lists a voter we hold no person for. They are kept as listed.',
                           'scheme', lv.scheme, 'value', lv.value, 'name', min(lv.name), 'state', min(lv.state),
                           'vote_event_ids', jsonb_agg(lv.vote_event_id ORDER BY lv.vote_event_id))
        FROM public_record.vote_listed_voter lv GROUP BY lv.scheme, lv.value""",
    "source_note": f"""SELECT 'source_note:' || ve.id, ve.url, {SAVED_COPY},
        jsonb_build_object('what', 'The source says this about its own data. The vote is kept with the note.',
                           'vote_event_id', ve.id, 'note', ve.source_note)
        FROM public_record.vote_event ve WHERE ve.source_note IS NOT NULL""",
    "portrait_no_license": """SELECT 'portrait_no_license:' || pt.person_id || ':' || pt.file, pt.page_url, pt.fetch_id,
        jsonb_build_object('what', 'The source gives no licence for this portrait, so no page shows it. It is kept as published.',
                           'person_id', pt.person_id, 'source_id', pt.source_id, 'file', pt.file)
        FROM public_record.portrait pt WHERE pt.license IS NULL""",
}


def propose_position(con, archive_dir, proposed, source_url, created_by):
    """Put a stated position in the review queue and save a copy of the page it cites.

    proposed: person_id, bill_id, position, stated_at (ISO date), quote, scope, source_kind.
    Returns the review item's id. Raises ValueError when the proposal is incomplete.
    """
    if not source_url:
        raise ValueError("a stated position needs a source link")
    if proposed["position"] not in POSITIONS or proposed["scope"] not in SCOPES:
        raise ValueError(f"position must be one of {POSITIONS} and scope one of {SCOPES}")
    date.fromisoformat(proposed["stated_at"])
    for table, key in (("person", "person_id"), ("bill", "bill_id")):
        if not con.execute(f"SELECT 1 FROM {table} WHERE id = %s", (proposed[key],)).fetchone():
            raise ValueError(f"no {table} with id {proposed[key]}")
    add_source(con, SOURCE, "Saved copies of pages our stated positions cite", None, "kept as a record; not republished")
    copy = fetch(con, SOURCE, source_url, archive_dir)
    item = con.execute("""INSERT INTO review_item (kind, source_url, source_fetch_id, proposed, created_by)
                          VALUES ('stated_position', %s, %s, %s, %s) RETURNING id""",
                       (source_url, copy.id, Jsonb(proposed), created_by)).fetchone()[0]
    con.commit()
    return item


def _decide(con, item_id, status, reviewer, note=None, kind=None):
    if not reviewer:
        raise ValueError("a decision needs a named reviewer")
    row = con.execute("SELECT status, source_url, source_fetch_id, proposed, kind FROM review_item WHERE id = %s FOR UPDATE", (item_id,)).fetchone()
    if kind and row[4] != kind:
        raise ValueError(f"review item {item_id} is a {row[4]}, not a {kind}")
    if row[0] != "pending":
        raise ValueError(f"review item {item_id} is already {row[0]}")
    con.execute("UPDATE review_item SET status = %s, decided_by = %s, decided_at = now(), decision_note = %s WHERE id = %s",
                (status, reviewer, note, item_id))
    return row[:4]


def approve(con, item_id, reviewer):
    """Approve a queued stated position. Returns the id of the stated_position it becomes."""
    _, source_url, source_fetch_id, p = _decide(con, item_id, "approved", reviewer, kind="stated_position")
    position = con.execute(
        """INSERT INTO stated_position (person_id, bill_id, position, stated_at, quote, scope, source_kind,
                                        source_url, source_fetch_id, review_item_id)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
        (p["person_id"], p["bill_id"], p["position"], p["stated_at"], p.get("quote"), p["scope"], p.get("source_kind"),
         source_url, source_fetch_id, item_id)).fetchone()[0]
    con.commit()
    return position


def reject(con, item_id, reviewer, note):
    """Reject a queued proposal, with the reason."""
    _decide(con, item_id, "rejected", reviewer, note)
    con.commit()


def note_oddities(con):
    """Put every oddity the store now shows, and the queue does not yet hold, in the review queue. Returns {kind: new notes}."""
    found = {}
    for kind, select in ODDITIES.items():
        new = con.execute(f"""INSERT INTO editorial.review_item (key, source_url, source_fetch_id, proposed, kind, created_by)
                              SELECT k, u, f, p, 'source_oddity', 'collector' FROM ({select}) AS found (k, u, f, p)
                              ON CONFLICT (key) DO NOTHING""").rowcount
        if new:
            found[kind] = new
    return found


def waiting(con, days=7):
    """Returns [(kind, notes, oldest day as YYYY-MM-DD)] for the notes on odd parts of the record pending longer than `days`,
    by kind."""
    return con.execute("""SELECT split_part(key, ':', 1), count(*), min(created_at)::date::text FROM editorial.review_item
                          WHERE kind = 'source_oddity' AND status = 'pending' AND created_at < now() - make_interval(days => %s)
                          GROUP BY 1 ORDER BY 1""", (days,)).fetchall()


def resolve(con, item_id, reviewer, note):
    """Close a source oddity, saying what was done (kept as published, reported to the source, fixed by the source)."""
    if not note:
        raise ValueError("closing an oddity needs a note of what was done")
    _decide(con, item_id, "approved", reviewer, note, kind="source_oddity")
    con.commit()


def correct(con, entity_type, entity_id, was, now_is, created_by):
    """Record a public correction: what we had wrong and what is right."""
    con.execute("INSERT INTO correction (entity_type, entity_id, was, now_is, created_by) VALUES (%s, %s, %s, %s, %s)",
                (entity_type, entity_id, was, now_is, created_by))
    con.commit()
