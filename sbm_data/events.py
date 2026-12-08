"""Turns the state of the store into the site's feed of events, each recorded once."""

DETECTORS = {
    "bill_introduced": """SELECT 'bill_introduced:' || id, 'bill_introduced', 'bill', id, introduced FROM bill""",
    "became_law": """SELECT 'became_law:' || b.id, 'became_law', 'bill', b.id,
                            (SELECT min(a.date) FROM bill_action a WHERE a.bill_id = b.id AND a.action_code IN ('36000', '41000'))
                     FROM bill b WHERE b.law_number IS NOT NULL""",
    "vote_scheduled": """SELECT 'vote_scheduled:' || body_id || ':' || source_item_id, 'vote_scheduled', 'bill', bill_id, week
                         FROM schedule_item WHERE bill_id IS NOT NULL AND removed_at IS NULL""",
    "vote_result": """SELECT 'vote_result:' || id, 'vote_result', 'vote_event', id, date FROM vote_event""",
    "said_not_voted": """SELECT 'said_not_voted:' || f.vote_event_id || ':' || f.person_id, 'said_not_voted', 'person', f.person_id, ve.date
                         FROM said_not_voted f JOIN vote_event ve ON ve.id = f.vote_event_id""",
}


# The detectors that scan a whole table, and the tables a run must have written for them to find anything new. The
# others read tables editors also write, outside any collect run, and cost a few milliseconds, so they always run.
SOURCES = {"bill_introduced": ("bill",), "became_law": ("bill", "bill_action"), "vote_result": ("vote_event",)}


def detect(con, changed=None):
    """Record every event the store now shows that is not yet recorded: all of them, or with `changed` (rows written per
    table, as db.changed counts them) only those a table written this run could have made. Returns {event type: new events}."""
    found = {}
    for event_type, select in DETECTORS.items():
        if changed is not None and event_type in SOURCES and not any(changed.get(t) for t in SOURCES[event_type]):
            continue
        new = con.execute(f"INSERT INTO event (key, event_type, entity_type, entity_id, occurred_at) {select}"
                          " ON CONFLICT (key) DO NOTHING").rowcount
        if new:
            found[event_type] = new
    return found
