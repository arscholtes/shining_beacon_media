"""Every lookup the pages and loaders make has an index that leads with the column looked up (db/schema.sql)."""
import pytest

LOOKUPS = [
    ("a member's votes", "SELECT vote_event_id FROM vote_position WHERE person_id = 'X'", "vote_position", "person_id"),
    ("a member's bills", "SELECT id FROM bill WHERE sponsor_id = 'X'", "bill", "sponsor_id"),
    ("a member's cosponsorships", "SELECT bill_id FROM bill_cosponsor WHERE person_id = 'X'", "bill_cosponsor", "person_id"),
    ("a member's committees", "SELECT committee_id FROM committee_membership WHERE person_id = 'X'", "committee_membership", "person_id"),
    ("a chamber's latest votes", "SELECT id FROM vote_event WHERE body_id = 'us-senate' ORDER BY date DESC LIMIT 20", "vote_event", "body_id"),
    ("a Congress's votes in a chamber", "SELECT id FROM vote_event WHERE congress = 95 AND body_id = 'us-house'", "vote_event", "congress"),
    ("the feed's latest entries", "SELECT key FROM event ORDER BY occurred_at DESC LIMIT 20", "event", "occurred_at"),
    ("the feed's latest of one kind", "SELECT key FROM event WHERE event_type = 'vote_result' ORDER BY occurred_at DESC LIMIT 20", "event", "event_type"),
    ("a Congress's newest bills", "SELECT id FROM bill WHERE session = '118' ORDER BY introduced DESC LIMIT 50", "bill", "session"),
    ("the bills sent to the President", "SELECT bill_id, date FROM bill_action WHERE action_code = '28000'", "bill_action", "action_code"),
    ("a source's latest fetch", "SELECT id FROM fetch_log WHERE source_id = 'X' ORDER BY requested_at DESC, id DESC LIMIT 1", "fetch_log", "source_id"),
]

READ_FROM_AN_INDEX_ALONE = [
    ("a member's votes and answers", "SELECT vote_event_id, option FROM vote_position WHERE person_id = 'X'", "vote_position"),
    ("a bill's latest action", "SELECT max(date) FROM bill_action WHERE bill_id = 'X'", "bill_action"),
]


def leading_columns(con, plan, table):
    found = []
    def walk(node):
        if node.get("Relation Name") == table and "Index Name" in node or node.get("Node Type") == "Bitmap Index Scan":
            found.append(con.execute("""SELECT a.attname FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
                                        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
                                        WHERE c.relname = %s""", (node["Index Name"],)).fetchone()[0])
        for child in node.get("Plans", []):
            walk(child)
    walk(plan["Plan"])
    return found


@pytest.mark.parametrize("purpose, query, table, column", LOOKUPS, ids=[l[0] for l in LOOKUPS])
def test_each_lookup_is_served_by_an_index_leading_with_its_column(con, purpose, query, table, column):
    con.execute("SET LOCAL enable_seqscan = off")
    plan = con.execute("EXPLAIN (FORMAT JSON) " + query).fetchone()[0][0]
    assert column in leading_columns(con, plan, table), f"{purpose}: no index on {table} leads with {column}"


def node_types(plan, table=None):
    """The node types of a plan, top down: of every node, or of the scans of `table`."""
    found = []
    def walk(node):
        if table is None or node.get("Relation Name") == table:
            found.append(node["Node Type"])
        for child in node.get("Plans", []):
            walk(child)
    walk(plan["Plan"])
    return found


@pytest.mark.parametrize("purpose, query, table", READ_FROM_AN_INDEX_ALONE, ids=[r[0] for r in READ_FROM_AN_INDEX_ALONE])
def test_each_lookup_that_needs_only_indexed_columns_is_read_from_an_index_alone(con, purpose, query, table):
    con.execute("SET LOCAL enable_seqscan = off")
    con.execute("SET LOCAL enable_bitmapscan = off")
    plan = con.execute("EXPLAIN (FORMAT JSON) " + query).fetchone()[0][0]
    scans = node_types(plan, table)
    assert scans == ["Index Only Scan"], f"{purpose}: read by {scans}, which visits the table"


def test_the_feeds_latest_votes_come_newest_first_without_a_sort(con):
    con.execute("SET LOCAL enable_seqscan = off")
    plan = con.execute("""EXPLAIN (FORMAT JSON) SELECT key FROM event WHERE event_type = 'vote_result' AND entity_type = 'vote_event'
                          ORDER BY occurred_at DESC NULLS LAST LIMIT 3""").fetchone()[0][0]
    assert "Sort" not in node_types(plan), "the front page's latest votes sort the whole feed of roll calls"
