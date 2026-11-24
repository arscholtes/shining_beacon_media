"""What Shining Beacon's own people write: proposals awaiting review, approved stated positions, corrections.
Nothing a tool or an agent proposes is published until a named reviewer approves it."""
from datetime import date

from psycopg.types.json import Jsonb

from .db import add_source
from .fetch import fetch

SOURCE = "editorial-sources"
POSITIONS = ("yea", "nay", "leaning_yea", "leaning_nay", "undecided")
SCOPES = ("passage", "cloture", "amendment", "nomination")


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


def _decide(con, item_id, status, reviewer, note=None):
    if not reviewer:
        raise ValueError("a decision needs a named reviewer")
    row = con.execute("SELECT status, source_url, source_fetch_id, proposed FROM review_item WHERE id = %s FOR UPDATE", (item_id,)).fetchone()
    if row[0] != "pending":
        raise ValueError(f"review item {item_id} is already {row[0]}")
    con.execute("UPDATE review_item SET status = %s, decided_by = %s, decided_at = now(), decision_note = %s WHERE id = %s",
                (status, reviewer, note, item_id))
    return row


def approve(con, item_id, reviewer):
    """Approve a queued stated position. Returns the id of the stated_position it becomes."""
    _, source_url, source_fetch_id, p = _decide(con, item_id, "approved", reviewer)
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


def correct(con, entity_type, entity_id, was, now_is, created_by):
    """Record a public correction: what we had wrong and what is right."""
    con.execute("INSERT INTO correction (entity_type, entity_id, was, now_is, created_by) VALUES (%s, %s, %s, %s, %s)",
                (entity_type, entity_id, was, now_is, created_by))
    con.commit()
