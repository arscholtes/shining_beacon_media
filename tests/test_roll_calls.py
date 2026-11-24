import shutil

import pytest

from conftest import FIXTURES, ROSTER, SOURCES

VOTES = FIXTURES / "votes"


@pytest.fixture
def people(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    for bill_id, body, identifier in (("us-119-hr-1", "us-house", "H.R. 1"), ("us-119-s-1", "us-senate", "S. 1")):
        con.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES (%s, %s, '119', %s)", (bill_id, body, identifier))
    con.commit()
    return con


@pytest.fixture
def site(web):
    """The fixture votes, served where the House and Senate keep theirs. Returns (directory, base URL)."""
    shutil.copytree(VOTES, web[0], dirs_exist_ok=True)
    return web


def load(con, site, tmp_path):
    from sbm_data.loaders import roll_calls

    return roll_calls.load(con, tmp_path / "archive", 119, 1, house_url=site[1], senate_url=site[1], delay=0)


def test_a_house_vote_is_loaded_with_the_sources_own_result(people, site, tmp_path):
    assert load(people, site, tmp_path) == {"house": 2, "senate": 1}

    event = people.execute("""SELECT body_id, bill_id, congress, session, roll_number, date, time, question, motion, vote_type,
                                     result, yea, nay, present, not_voting FROM vote_event WHERE id = 'us-119-1-h-1'""").fetchone()
    assert event == ("us-house", "us-119-hr-1", 119, 1, 1, "2025-02-11", "18:24", "On Passage", "Example Roads Act",
                     "2/3 YEA-AND-NAY", "Failed", 1, 1, 0, 0)
    positions = people.execute("SELECT person_id, option FROM vote_position WHERE vote_event_id = 'us-119-1-h-1' ORDER BY 1").fetchall()
    assert positions == [("H000001", "Yea"), ("R000001", "Nay")]


def test_a_speaker_election_records_who_each_member_named(people, site, tmp_path):
    load(people, site, tmp_path)

    assert people.execute("SELECT question, result, yea, nay, bill_id FROM vote_event WHERE id = 'us-119-1-h-2'").fetchone() == (
        "Election of the Speaker", "Johnson (LA)", None, None, None)
    positions = people.execute("SELECT person_id, option FROM vote_position WHERE vote_event_id = 'us-119-1-h-2' ORDER BY 1").fetchall()
    assert positions == [("H000001", "Johnson (LA)"), ("R000001", "Jeffries")]


def test_a_senate_vote_finds_each_senator_by_senate_id(people, site, tmp_path):
    load(people, site, tmp_path)

    event = people.execute("""SELECT body_id, bill_id, roll_number, date, time, question, motion, threshold, result, yea, nay
                              FROM vote_event WHERE id = 'us-119-1-s-1'""").fetchone()
    assert event == ("us-senate", "us-119-s-1", 1, "2025-01-09", "14:54", "On Cloture on the Motion to Proceed",
                     "Motion to Invoke Cloture: Motion to Proceed to S. 1", "3/5", "Cloture on the Motion to Proceed Agreed to", 1, 0)
    assert people.execute("SELECT person_id, option FROM vote_position WHERE vote_event_id = 'us-119-1-s-1'").fetchall() == [("S000001", "Yea")]


def test_a_second_run_asks_only_for_what_could_be_new(people, site, tmp_path):
    from sbm_data import db

    load(people, site, tmp_path)
    people.commit()
    before = people.execute("SELECT count(*) FROM fetch_log").fetchone()[0]
    db.changed.clear()

    assert load(people, site, tmp_path) == {"house": 2, "senate": 1}

    asked = [r[0].rsplit("/", 1)[1] for r in people.execute("SELECT url FROM fetch_log WHERE id > %s ORDER BY id", (before,))]
    assert asked == ["roll003.xml", "vote_menu_119_1.xml"]
    assert dict(db.changed) == {}


def test_a_vote_published_later_is_picked_up(people, site, tmp_path):
    load(people, site, tmp_path)
    people.commit()
    third = (VOTES / "evs/2025/roll001.xml").read_text().replace("<rollcall-num>1<", "<rollcall-num>3<")
    (site[0] / "evs/2025/roll003.xml").write_text(third)
    (site[0] / "evs/2025/roll004.xml").write_text('<xml>Error sanitizing file "roll004.xml". Please try again.</xml>')

    assert load(people, site, tmp_path)["house"] == 3
    assert people.execute("SELECT count(*) FROM vote_position WHERE vote_event_id = 'us-119-1-h-3'").fetchone()[0] == 2


def test_a_voter_nobody_can_identify_fails_the_run_and_is_named(people, site, tmp_path):
    path = site[0] / "evs/2025/roll001.xml"
    path.write_text(path.read_text().replace('name-id="H000001"', 'name-id="Z999999"'))

    with pytest.raises(ValueError, match="Z999999"):
        load(people, site, tmp_path)
    people.rollback()
    assert people.execute("SELECT count(*) FROM vote_event").fetchone()[0] == 0


def test_totals_that_disagree_with_the_member_rows_fail_the_run(people, site, tmp_path):
    path = site[0] / "legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml"
    path.write_text(path.read_text().replace("<yeas>1</yeas>", "<yeas>2</yeas>"))

    with pytest.raises(ValueError, match="us-119-1-s-1"):
        load(people, site, tmp_path)


def test_a_run_that_stops_part_way_keeps_the_votes_it_finished(people, site, tmp_path):
    path = site[0] / "evs/2025/roll002.xml"
    path.write_text(path.read_text().replace('name-id="H000001"', 'name-id="Z999999"'))

    with pytest.raises(ValueError, match="us-119-1-h-2.*Z999999"):
        load(people, site, tmp_path)
    people.rollback()

    assert [r[0] for r in people.execute("SELECT id FROM vote_event")] == ["us-119-1-h-1"]
