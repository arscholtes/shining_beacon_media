import json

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


def roster(tmp_path, *members):
    path = tmp_path / "members.json"
    path.write_text(json.dumps({"congress": 120, "members": list(members)}))
    return path


def test_a_member_elect_s_party_is_spelled_as_the_legislator_files_spell_it(built):
    parties = {(p, b): party for p, b, party in built.execute("SELECT person_id, body_id, party FROM term WHERE status = 'elect'")}
    assert parties == {("elect-in-7", "us-house"): "Republican", ("R000001", "us-house"): "Democrat",
                       ("H000001", "us-senate"): "Republican"}


def test_an_independent_member_elect_is_written_independent(built, tmp_path):
    from sbm_data.loaders import congress_watch

    path = roster(tmp_path, {"id": "S-IN-ivy-independent", "chamber": "senate", "name": "Ivy Independent", "party": "I",
                             "state": "IN", "status": "new"})
    congress_watch.load(built, path, "2026-11-23")
    assert built.execute("SELECT party FROM term WHERE person_id = 'S-IN-ivy-independent'").fetchall() == [("Independent",)]


def test_a_party_letter_the_roster_loader_does_not_know_stops_the_load(built, tmp_path):
    from sbm_data.loaders import congress_watch

    path = roster(tmp_path, {"id": "S-IN-lou-libertarian", "chamber": "senate", "name": "Lou Libertarian", "party": "L",
                             "state": "IN", "status": "new"})
    with pytest.raises(ValueError, match=r"S-IN-lou-libertarian.*'L'"):
        congress_watch.load(built, path, "2026-11-23")


def sitting(con, pid, name, body, jurisdiction, district, start, end):
    con.execute("INSERT INTO person (id, name) VALUES (%s, %s)", (pid, name))
    con.execute("INSERT INTO term (person_id, body_id, office, jurisdiction_id, district, start_date, end_date, status)"
                " VALUES (%s, %s, %s, %s, %s, %s, %s, 'current')",
                (pid, body, "Senator" if body == "us-senate" else "Representative", jurisdiction, district, start, end))


def test_an_at_large_member_elect_is_stored_in_the_seat_the_legislator_files_use(built, tmp_path):
    from sbm_data.loaders import congress_legislators, congress_watch

    seat = congress_legislators._cd(built, "WY", 0)
    sitting(built, "W000001", "Walt Wyoming", "us-house", seat, "0", "2025-01-03", "2027-01-03")
    path = roster(tmp_path, {"id": "H-WY-1", "chamber": "house", "name": "Wren Newcomer", "party": "R", "state": "WY",
                             "district": 1, "status": "new"})
    congress_watch.load(built, path, "2026-11-23")
    assert built.execute("SELECT jurisdiction_id, district FROM term WHERE person_id = 'H-WY-1'").fetchall() == [(seat, "0")]


def test_district_1_stays_district_1_in_a_state_with_several_seats(built, tmp_path):
    from sbm_data.loaders import congress_watch

    path = roster(tmp_path, {"id": "H-IN-1", "chamber": "house", "name": "Fern Firstdistrict", "party": "D", "state": "IN",
                             "district": 1, "status": "new"})
    congress_watch.load(built, path, "2026-11-23")
    assert built.execute("SELECT jurisdiction_id, district FROM term WHERE person_id = 'H-IN-1'").fetchall() == [
        ("ocd-division/country:us/state:in/cd:1", "1")]


def test_a_senator_who_won_a_special_for_their_own_seat_gets_no_second_term(built, tmp_path):
    from sbm_data.loaders import congress_watch

    sitting(built, "M000002", "Mae Midterm", "us-senate", "ocd-division/country:us/state:in", None, "2026-11-04", "2029-01-03")
    path = roster(tmp_path, {"id": "M000002", "chamber": "senate", "name": "Mae Midterm", "party": "R", "state": "IN",
                             "status": "reelected"})
    congress_watch.load(built, path, "2026-11-23")
    assert built.execute("SELECT start_date, end_date, status FROM term WHERE person_id = 'M000002'").fetchall() == [
        ("2026-11-04", "2029-01-03", "current")]


def test_a_special_election_winner_waits_for_the_legislator_files_to_seat_them(built, tmp_path):
    from sbm_data.loaders import congress_watch

    sitting(built, "A000002", "Abe Appointee", "us-senate", "ocd-division/country:us/state:in", None, "2025-01-21", "2026-12-15")
    path = roster(tmp_path, {"id": "S-IN-nell-newcomer", "chamber": "senate", "name": "Nell Newcomer", "party": "D",
                             "state": "IN", "status": "new"})
    congress_watch.load(built, path, "2026-11-23")
    assert built.execute("SELECT name FROM person WHERE id = 'S-IN-nell-newcomer'").fetchall() == [("Nell Newcomer",)]
    assert built.execute("SELECT count(*) FROM term WHERE person_id = 'S-IN-nell-newcomer'").fetchone()[0] == 0


def withdrawn(member):
    return {**member, "name": None, "party": None, "status": "uncalled"}


def test_a_member_elect_the_roster_no_longer_names_loses_the_elect_term(built, tmp_path):
    from sbm_data.loaders import congress_watch

    assert built.execute("SELECT count(*) FROM term WHERE person_id = 'elect-in-7'").fetchone()[0] == 1
    members = json.loads(ROSTER.read_text())["members"]
    path = roster(tmp_path, *[withdrawn(m) if m["id"] == "elect-in-7" else m for m in members])
    congress_watch.load(built, path, "2026-11-23")
    assert built.execute("SELECT count(*) FROM term WHERE person_id = 'elect-in-7'").fetchone()[0] == 0
    assert built.execute("SELECT count(*) FROM term WHERE status = 'elect'").fetchone()[0] == 2


def test_after_the_congress_convenes_the_roster_removes_nothing(built, tmp_path):
    from sbm_data.loaders import congress_watch

    members = json.loads(ROSTER.read_text())["members"]
    path = roster(tmp_path, *[withdrawn(m) if m["id"] == "elect-in-7" else m for m in members])
    congress_watch.load(built, path, "2027-01-04")
    assert built.execute("SELECT status FROM term WHERE person_id = 'elect-in-7'").fetchall() == [("elect",)]


JANE = "ocd-person/11111111-1111-1111-1111-111111111111"
IN_9 = "ocd-division/country:us/state:in/cd:9"


def newcomer(name, pid="H-IN-9", state="IN", district=9, party="D"):
    return {"id": pid, "chamber": "house", "name": name, "party": party, "state": state, "district": district, "status": "new"}


def mayor_of_carmel(con, pid, name, party=None):
    con.execute("INSERT INTO person (id, name) VALUES (%s, %s)", (pid, name))
    con.execute("INSERT INTO term (person_id, office, party, jurisdiction_id, start_date, end_date, status)"
                " VALUES (%s, 'Mayor', %s, 'ocd-division/country:us/state:in/place:carmel', '2024-01-01', '2028-01-01', 'current')",
                (pid, party))


def test_a_state_legislator_elected_to_congress_stays_one_person(con, tmp_path):
    from sbm_data import build

    path = roster(tmp_path, *json.loads(ROSTER.read_text())["members"], newcomer("Jane Doe"))
    build.run(con, SOURCES, path, today="2026-11-23")
    assert person_for(con, "congress-watch", "H-IN-9") == JANE
    assert con.execute("SELECT count(*) FROM person WHERE name = 'Jane Doe'").fetchone()[0] == 1
    assert con.execute("SELECT person_id FROM term WHERE status = 'elect' AND jurisdiction_id = %s", (IN_9,)).fetchall() == [(JANE,)]

    again = build.run(con, SOURCES, path, today="2026-11-23")
    assert dict(again["changed"]) == {}


def test_a_former_member_of_congress_elected_again_stays_one_person(built, tmp_path):
    from sbm_data.loaders import congress_watch

    congress_watch.load(built, roster(tmp_path, newcomer("Otis Oldmember", party="R")), "2026-11-23")
    assert person_for(built, "congress-watch", "H-IN-9") == "O000001"
    assert built.execute("SELECT person_id FROM term WHERE status = 'elect' AND jurisdiction_id = %s", (IN_9,)).fetchall() == [("O000001",)]


def test_two_people_of_that_name_in_the_state_means_no_match(built, tmp_path):
    from sbm_data.loaders import congress_watch

    mayor_of_carmel(built, "ocd-person/jane-doe-of-carmel", "Jane Doe")
    congress_watch.load(built, roster(tmp_path, newcomer("Jane Doe")), "2026-11-23")
    assert person_for(built, "congress-watch", "H-IN-9") == "H-IN-9"


def test_a_namesake_in_another_state_is_not_matched(built, tmp_path):
    from sbm_data.loaders import congress_watch

    congress_watch.load(built, roster(tmp_path, newcomer("Jane Doe", pid="H-WY-1", state="WY", district=1)), "2026-11-23")
    assert person_for(built, "congress-watch", "H-WY-1") == "H-WY-1"


def test_a_namesake_of_the_other_party_in_the_state_is_not_matched(built, tmp_path):
    from sbm_data.loaders import congress_watch

    congress_watch.load(built, roster(tmp_path, newcomer("Jane Doe", party="R")), "2026-11-23")
    assert person_for(built, "congress-watch", "H-IN-9") == "H-IN-9"
    assert built.execute("SELECT count(*) FROM term WHERE person_id = %s AND status = 'elect'", (JANE,)).fetchone()[0] == 0


@pytest.mark.parametrize("label", ["Democratic-Farmer-Labor", "Democratic/Working Families", "Progressive/Democratic"])
def test_a_namesake_whose_party_label_names_the_member_elect_s_party_is_matched(built, tmp_path, label):
    from sbm_data.loaders import congress_watch

    mayor_of_carmel(built, "ocd-person/pat-later", "Pat Later", party=label)
    congress_watch.load(built, roster(tmp_path, newcomer("Pat Later")), "2026-11-23")
    assert person_for(built, "congress-watch", "H-IN-9") == "ocd-person/pat-later"


def test_a_namesake_in_a_nonpartisan_office_is_matched(built, tmp_path):
    from sbm_data.loaders import congress_watch

    mayor_of_carmel(built, "ocd-person/pat-later", "Pat Later", party="Nonpartisan")
    congress_watch.load(built, roster(tmp_path, newcomer("Pat Later")), "2026-11-23")
    assert person_for(built, "congress-watch", "H-IN-9") == "ocd-person/pat-later"


def test_a_match_the_sources_no_longer_support_is_undone_before_the_congress_convenes(built, tmp_path):
    from sbm_data import db
    from sbm_data.loaders import congress_watch

    congress_watch.load(built, roster(tmp_path, newcomer("Jane Doe")), "2026-11-23")
    assert person_for(built, "congress-watch", "H-IN-9") == JANE
    own = built.execute("SELECT id FROM term WHERE person_id = %s AND status <> 'elect' ORDER BY id", (JANE,)).fetchall()
    assert own

    path = roster(tmp_path, newcomer("Jane Doe", party="R"))
    congress_watch.load(built, path, "2026-11-23")

    assert person_for(built, "congress-watch", "H-IN-9") == "H-IN-9"
    assert built.execute("SELECT person_id FROM term WHERE status = 'elect' AND jurisdiction_id = %s", (IN_9,)).fetchall() == [("H-IN-9",)]
    assert built.execute("SELECT id FROM term WHERE person_id = %s ORDER BY id", (JANE,)).fetchall() == own

    db.changed.clear()
    congress_watch.load(built, path, "2026-11-23")
    assert dict(db.changed) == {}


def test_a_match_an_earlier_rule_stored_is_undone_when_the_rule_no_longer_supports_it(built, tmp_path):
    from sbm_data import db
    from sbm_data.loaders import congress_legislators, congress_watch

    db.add_identifier(built, "congress-watch", "H-IN-9", JANE, "congress-watch")
    db.upsert_term(built, {"person_id": JANE, "body_id": "us-house", "office": "Representative",
                           "jurisdiction_id": congress_legislators._cd(built, "IN", 9), "district": "9", "party": "Republican",
                           "start_date": "2027-01-03", "end_date": "2029-01-03", "status": "elect", "source_id": "congress-watch"})
    assert person_for(built, "congress-watch", "H-IN-9") == JANE

    congress_watch.load(built, roster(tmp_path, newcomer("Jane Doe", party="R")), "2026-11-23")

    assert person_for(built, "congress-watch", "H-IN-9") == "H-IN-9"
    assert built.execute("SELECT count(*) FROM term WHERE person_id = %s AND status = 'elect'", (JANE,)).fetchone()[0] == 0


def test_a_member_elect_we_come_to_hold_later_is_moved_onto_that_person(built, tmp_path):
    from sbm_data.loaders import congress_watch

    path = roster(tmp_path, newcomer("Pat Later"))
    congress_watch.load(built, path, "2026-11-23")
    assert person_for(built, "congress-watch", "H-IN-9") == "H-IN-9"
    mayor_of_carmel(built, "ocd-person/pat-later", "Pat Later")
    congress_watch.load(built, path, "2026-11-23")

    assert person_for(built, "congress-watch", "H-IN-9") == "ocd-person/pat-later"
    assert built.execute("SELECT count(*) FROM person WHERE id = 'H-IN-9'").fetchone()[0] == 0
    assert built.execute("SELECT person_id FROM term WHERE status = 'elect' AND jurisdiction_id = %s", (IN_9,)).fetchall() == [
        ("ocd-person/pat-later",)]


def test_after_the_congress_convenes_a_member_elect_is_not_moved(built, tmp_path):
    from sbm_data.loaders import congress_watch

    path = roster(tmp_path, newcomer("Pat Later"))
    congress_watch.load(built, path, "2026-11-23")
    mayor_of_carmel(built, "ocd-person/pat-later", "Pat Later")
    congress_watch.load(built, path, "2027-01-04")
    assert person_for(built, "congress-watch", "H-IN-9") == "H-IN-9"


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
