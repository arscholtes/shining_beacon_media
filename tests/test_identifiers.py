import pytest

from conftest import ROSTER, SOURCES, SOURCES_2027


@pytest.fixture
def built(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    return con


def person_for(con, scheme, value):
    row = con.execute("SELECT person_id FROM person_identifier WHERE scheme = %s AND value = %s", (scheme, value)).fetchone()
    return row and row[0]


def test_every_current_member_of_congress_has_a_bioguide_id(built):
    missing = built.execute("""
        SELECT t.person_id FROM term t
        WHERE t.status = 'current' AND t.body_id IN ('us-house', 'us-senate')
          AND NOT EXISTS (SELECT 1 FROM person_identifier i WHERE i.person_id = t.person_id AND i.scheme = 'bioguide')
    """).fetchall()
    assert missing == []
    assert built.execute("SELECT count(*) FROM term WHERE status = 'current' AND body_id IN ('us-house', 'us-senate')").fetchone()[0] == 3


def test_every_current_senator_has_a_senate_id(built):
    missing = built.execute("""
        SELECT t.person_id FROM term t
        WHERE t.status = 'current' AND t.body_id = 'us-senate'
          AND NOT EXISTS (SELECT 1 FROM person_identifier i WHERE i.person_id = t.person_id AND i.scheme = 'lis')
    """).fetchall()
    assert missing == []


@pytest.mark.parametrize("scheme, value, person", [
    ("lis", "S900", "S000001"),
    ("govtrack", "400003", "S000001"),
    ("icpsr", "49001", "S000001"),
    ("fec", "S0IN00001", "S000001"),
    ("fec", "H0IN05001", "S000001"),
    ("bioguide_previous", "V000000", "V000001"),
    ("govtrack", "400100", "sbm-exec-president-1955"),
    ("openstates", "ocd-person/11111111-1111-1111-1111-111111111111", "ocd-person/11111111-1111-1111-1111-111111111111"),
])
def test_an_outside_id_leads_to_one_person(built, scheme, value, person):
    assert person_for(built, scheme, value) == person


def test_a_retired_bioguide_id_is_not_a_current_one(built):
    assert person_for(built, "bioguide", "V000000") is None


def test_person_keeps_no_second_copy_of_an_id(built):
    columns = {r[0] for r in built.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'person'")}
    assert columns and not columns & {"bioguide", "govtrack", "fec_ids", "openstates"}


def test_a_sitting_member_elected_to_the_other_chamber_stays_one_person(built):
    assert built.execute("SELECT count(*) FROM person WHERE name = 'Hal Housemember'").fetchone()[0] == 1
    assert person_for(built, "congress-watch", "S-IN-hal-housemember") == "H000001"
    terms = built.execute("SELECT body_id, status FROM term WHERE person_id = 'H000001' ORDER BY start_date").fetchall()
    assert terms == [("us-house", "current"), ("us-senate", "elect")]


def test_a_member_elect_keeps_one_row_when_congress_seats_them(built):
    from sbm_data import build

    people_before = built.execute("SELECT count(*) FROM person").fetchone()[0]
    assert person_for(built, "bioguide", "N000001") is None

    build.run(built, SOURCES_2027, ROSTER, today="2027-01-04")

    assert built.execute("SELECT count(*) FROM person").fetchone()[0] == people_before
    assert person_for(built, "bioguide", "N000001") == "elect-in-7"
    assert built.execute("SELECT status, source_id FROM term WHERE person_id = 'elect-in-7'").fetchall() == [("current", "congress-legislators")]
    assert built.execute("SELECT status FROM term WHERE person_id = 'H000001' AND body_id = 'us-senate'").fetchall() == [("current",)]
    assert built.execute("SELECT count(*) FROM term WHERE status = 'elect'").fetchone()[0] == 0

    again = build.run(built, SOURCES_2027, ROSTER, today="2027-01-04")
    assert dict(again["changed"]) == {}
