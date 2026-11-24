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
    ("app_user", "reader"), ("follow", "reader"), ("alert_pref", "reader"), ("notification", "reader"),
])
def test_each_table_lives_in_its_owning_schema(con, table, schema):
    assert schema_of(con, table) == [schema]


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
