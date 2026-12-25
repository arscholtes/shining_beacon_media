import psycopg
import pytest


def schema_of(con, table):
    rows = con.execute(
        "SELECT table_schema FROM information_schema.tables WHERE table_name = %s"
        " AND table_schema NOT IN ('pg_catalog', 'information_schema')",
        (table,),
    ).fetchall()
    return [r[0] for r in rows]


@pytest.mark.parametrize("table, schema", [
    ("person", "public_record"), ("term", "public_record"), ("bill", "public_record"),
    ("vote_position", "public_record"), ("social_post", "public_record"),
    ("stated_position", "editorial"), ("media_item", "editorial"), ("wiki_entry", "editorial"),
    ("show", "editorial"),
])
def test_each_table_lives_in_its_owning_schema(con, table, schema):
    assert schema_of(con, table) == [schema]


def test_connecting_does_not_wait_on_a_loader_that_is_writing(con, database_url):
    import threading

    from sbm_data.db import connect

    con.execute("INSERT INTO person (id, name) VALUES ('X000002', 'Held Open')")   # a write left uncommitted
    opened = []
    second = threading.Thread(target=lambda: opened.append(connect(database_url)), daemon=True)
    second.start()
    second.join(5)

    assert opened, "a second connection waited more than five seconds for the first one's transaction"
    opened[0].close()


@pytest.mark.parametrize("table", ["app_user", "user_location", "follow", "alert_pref", "notification"])
def test_reader_tables_are_left_to_the_web_app(con, table):
    assert schema_of(con, table) == []


LINEUP = [
    ("yea-or-nay", "Yea or Nay", "Bills in Congress"),
    ("the-whip-count", "The Whip Count", "Vote nights, live. After Hours from 9"),
    ("faithfully-executed", "Faithfully Executed", "White House and agencies"),
    ("so-ordered", "So Ordered", "The Supreme Court and federal bench"),
    ("the-several-states", "The Several States", "Statehouses, local, territories"),
    ("among-nations", "Among Nations", "Treaties, war powers, arms and aid"),
    ("in-congress-assembled", "In Congress Assembled", "History, from the record"),
]

RUNDOWNS = {
    "yea-or-nay": [("The Question", 2), ("Bill Breakdown", 10), ("The Ledger", 4), ("For & Against", 8),
                   ("Where They Stand", 5), ("Your Call", 3)],
    "the-whip-count": [("The Count", 6), ("The Undecideds", 6), ("The Call", 15), ("Said vs. Voted", 5), ("The Aftermath", 4)],
    "faithfully-executed": [("The Signing Desk", 5), ("The Fine Print", 9), ("The Agency File", 6), ("Advice & Consent", 4),
                            ("Checks", 5), ("Comment Period", 3)],
    "so-ordered": [("The Question", 3), ("Below", 5), ("The Bench", 8), ("The Holding", 6), ("In Their Words", 6),
                   ("Monday Morning", 4)],
    "the-several-states": [("The Map", 4), ("The Laboratory", 9), ("Statehouse Roll Call", 6), ("Closer to Home", 5),
                           ("The Territories", 4), ("Your Statehouse", 2)],
    "among-nations": [("The Dispatch", 4), ("The Treaty Table", 7), ("War Monitor", 8), ("The Purse Abroad", 6),
                      ("The Cable", 5), ("Advice & Consent", 3)],
    "in-congress-assembled": [("The Record", 5), ("The Room", 6), ("The Debate", 9), ("The Division", 5), ("The Echo", 5)],
}


def lineup(con):
    return con.execute("SELECT id, name, covers FROM show ORDER BY position").fetchall()


def rundowns(con):
    found = {}
    for show_id, name, minutes in con.execute("SELECT show_id, name, minutes FROM show_segment ORDER BY show_id, position"):
        found.setdefault(show_id, []).append((name, minutes))
    return found


def test_the_seven_shows_are_listed_in_the_order_every_show_board_uses(con):
    assert lineup(con) == LINEUP


def test_every_show_has_its_boards_rundown(con):
    assert rundowns(con) == RUNDOWNS
    assert con.execute("SELECT count(*) FROM show_segment WHERE about = ''").fetchone()[0] == 0


def test_a_store_seeded_with_six_shows_takes_the_seventh_and_the_boards_wording(con):
    from sbm_data.db import SCHEMA

    con.execute("DELETE FROM show_segment WHERE show_id <> 'yea-or-nay'")
    con.execute("DELETE FROM show WHERE id = 'among-nations'")
    con.execute("UPDATE show SET position = 6 WHERE id = 'in-congress-assembled'")
    con.execute("UPDATE show SET covers = v.old FROM (VALUES ('the-whip-count', 'Vote nights, live'), ('so-ordered', 'The courts'),"
                " ('in-congress-assembled', 'History, from the Congressional Wiki')) AS v(id, old) WHERE show.id = v.id")
    con.execute("UPDATE show SET covers = 'An editor''s own words' WHERE id = 'yea-or-nay'")
    assert [r[0] for r in lineup(con)] == [s[0] for s in LINEUP if s[0] != "among-nations"]

    con.execute(SCHEMA.read_text())
    assert lineup(con) == [(i, n, "An editor's own words" if i == "yea-or-nay" else c) for i, n, c in LINEUP]
    assert rundowns(con) == RUNDOWNS


def test_a_show_going_live_is_an_event_a_reader_can_ask_for(con):
    assert con.execute("SELECT count(*) FROM event_type WHERE id = 'show_live'").fetchone()[0] == 1


def test_no_per_reader_poll_answers_are_stored(con):
    assert schema_of(con, "poll_response") == []


def test_posts_have_nowhere_to_keep_a_deleted_copy(con):
    columns = {r[0] for r in con.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'social_post'")}
    assert columns and not columns & {"deleted_at", "archived_copy_url"}


def test_a_duplicate_term_is_rejected(con):
    con.execute("INSERT INTO jurisdiction (id, name, type) VALUES ('ocd-division/country:us', 'United States', 'country')")
    con.execute("INSERT INTO person (id, name) VALUES ('X000001', 'Example Person')")
    term = "INSERT INTO term (person_id, office, start_date) VALUES ('X000001', 'Senator', '2025-01-03')"
    con.execute(term)
    with pytest.raises(psycopg.errors.UniqueViolation):
        con.execute(term)


def test_a_stated_position_needs_a_source_link(con):
    con.execute("INSERT INTO person (id, name) VALUES ('X000001', 'Example Person')")
    with pytest.raises(psycopg.errors.NotNullViolation):
        con.execute("INSERT INTO stated_position (person_id, position) VALUES ('X000001', 'yea')")
