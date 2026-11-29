"""Roll calls the Clerk's and the Senate's own files cannot give, from Voteview's per-Congress CSV files (sbm_data/loaders/voteview.py)."""
import shutil

import pytest

from conftest import FIXTURES, ROSTER, SOURCES

VOTEVIEW = FIXTURES / "voteview"


@pytest.fixture
def people(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    return con


@pytest.fixture
def site(web):
    """The fixture files, served where Voteview keeps them. Returns (directory, base URL)."""
    shutil.copytree(VOTEVIEW, web[0], dirs_exist_ok=True)
    return web


def load(con, site, tmp_path, congress, chamber):
    from sbm_data.loaders import voteview

    return voteview.load(con, tmp_path / "archive", congress, chamber, base_url=site[1])


def event(con, vote_id):
    return con.execute("""SELECT body_id, congress, session, roll_number, date, question, motion, threshold, result,
                                 yea, nay, present, not_voting, source_id FROM vote_event WHERE id = %s""", (vote_id,)).fetchone()


def positions(con, vote_id):
    return con.execute("SELECT person_id, option FROM vote_position WHERE vote_event_id = %s ORDER BY 1", (vote_id,)).fetchall()


def test_a_vote_before_1989_has_voteviews_number_and_description_and_no_result(people, site, tmp_path):
    assert load(people, site, tmp_path, 95, "house") == {"roll calls": 2}

    assert event(people, "us-95-h-v2") == (
        "us-house", 95, None, None, "1977-01-04", None,
        "TO ORDER THE PREVIOUS QUESTION ON H. RES. 5, THE RULES OF THE HOUSE FOR THE 95TH CONGRESS.", None, None,
        1, 1, 0, 1, "voteview")


def test_members_are_found_by_our_icpsr_id_or_by_voteviews_bioguide_id(people, site, tmp_path):
    load(people, site, tmp_path, 95, "house")

    assert positions(people, "us-95-h-v2") == [("H000001", "Nay"), ("R000001", "Not Voting"), ("S000001", "Yea")]


def test_paired_and_announced_votes_keep_their_own_words_and_count_as_not_voting(people, site, tmp_path):
    load(people, site, tmp_path, 95, "house")

    assert positions(people, "us-95-h-v9") == [("H000001", "Present"), ("R000001", "Paired Nay"), ("S000001", "Paired Yea")]
    assert event(people, "us-95-h-v9")[9:13] == (0, 0, 1, 2)


def test_the_presidents_position_in_a_vote_file_is_not_a_members_vote(people, site, tmp_path):
    assert "95,House,2,99906,9" in (VOTEVIEW / "static/data/out/votes/H095_votes.csv").read_text()

    load(people, site, tmp_path, 95, "house")

    assert people.execute("SELECT count(*) FROM vote_position WHERE vote_event_id IN ('us-95-h-v2', 'us-95-h-v9')").fetchone()[0] == 6
    assert event(people, "us-95-h-v2")[12] == 1


def test_a_vote_from_1989_keeps_the_clerks_number_session_and_result(people, site, tmp_path):
    load(people, site, tmp_path, 107, "house")

    assert event(people, "us-107-1-h-3") == (
        "us-house", 107, 1, 3, "2001-01-03", "On Motion to Commit", "Adopting Rules for the One Hundred Seventh Congress", "1/2", "Failed",
        1, 1, 0, 0, "voteview")


def test_a_session_and_roll_number_written_as_decimals_are_read_as_whole_numbers(people, site, tmp_path):
    assert ",2.0,3.0," in (VOTEVIEW / "static/data/out/rollcalls/H101_rollcalls.csv").read_text()

    load(people, site, tmp_path, 101, "house")

    assert event(people, "us-101-2-h-3")[:4] == ("us-house", 101, 2, 3)


def test_a_senate_vote_before_1989_is_loaded(people, site, tmp_path):
    assert load(people, site, tmp_path, 95, "senate") == {"roll calls": 1}

    assert event(people, "us-95-s-v2")[:3] == ("us-senate", 95, None)
    assert positions(people, "us-95-s-v2") == [("S000001", "Yea")]


def test_voteview_is_recorded_with_the_citation_it_asks_for(people, site, tmp_path):
    load(people, site, tmp_path, 95, "senate")

    licence = people.execute("SELECT license FROM source WHERE id = 'voteview'").fetchone()[0]
    assert licence.startswith("no licence stated") and "Lewis, Jeffrey B., Keith Poole, Howard Rosenthal" in licence


def test_an_icpsr_id_and_a_bioguide_id_naming_different_people_fail_the_load(people, site, tmp_path):
    path = site[0] / "static/data/out/members/H095_members.csv"
    path.write_text(path.read_text().replace('"SENATOR, Sam",S000001', '"SENATOR, Sam",H000001'))
    assert '"SENATOR, Sam",H000001' in path.read_text()

    with pytest.raises(ValueError, match="icpsr 49001"):
        load(people, site, tmp_path, 95, "house")
    people.rollback()
    assert people.execute("SELECT count(*) FROM vote_event").fetchone()[0] == 0


def test_a_voter_we_hold_no_person_for_is_kept_as_voteview_lists_them(people, site, tmp_path):
    path = site[0] / "static/data/out/members/H095_members.csv"
    path.write_text(path.read_text().replace('"REPRESENTATIVE, Rita",R000001', '"REPRESENTATIVE, Rita",'))
    assert '"REPRESENTATIVE, Rita",,' in path.read_text()

    assert load(people, site, tmp_path, 95, "house") == {"roll calls": 2}

    rows = people.execute("SELECT vote_event_id, scheme, value, name, party, state, option FROM vote_listed_voter ORDER BY 1").fetchall()
    assert rows == [("us-95-h-v2", "icpsr", "49003", "REPRESENTATIVE, Rita", None, "IN", "Not Voting"),
                    ("us-95-h-v9", "icpsr", "49003", "REPRESENTATIVE, Rita", None, "IN", "Paired Nay")]
    assert event(people, "us-95-h-v2")[9:13] == (1, 1, 0, 1)


def test_voteviews_own_counts_that_differ_from_its_rows_are_kept_beside_them(people, site, tmp_path):
    path = site[0] / "static/data/out/rollcalls/H095_rollcalls.csv"
    path.write_text(path.read_text().replace("95,House,2,1977-01-04,,,,1,1,", "95,House,2,1977-01-04,,,,2,1,"))
    assert "95,House,2,1977-01-04,,,,2,1," in path.read_text()

    load(people, site, tmp_path, 95, "house")

    stated = lambda vote_id: people.execute("SELECT stated_totals FROM vote_event WHERE id = %s", (vote_id,)).fetchone()[0]
    assert stated("us-95-h-v2") == {"yea": 2, "nay": 1} and event(people, "us-95-h-v2")[9:11] == (1, 1)
    assert stated("us-95-h-v9") is None


def test_a_second_run_downloads_nothing_and_writes_nothing(people, site, tmp_path):
    from sbm_data import db

    load(people, site, tmp_path, 95, "house")
    people.commit()
    last = people.execute("SELECT max(id) FROM fetch_log").fetchone()[0]
    db.changed.clear()

    assert load(people, site, tmp_path, 95, "house") == {"roll calls": 2}

    assert [r[0] for r in people.execute("SELECT status FROM fetch_log WHERE id > %s", (last,))] == [304, 304, 304]
    assert dict(db.changed) == {}


def test_the_time_limit_stops_the_load_between_two_roll_calls(people, site, tmp_path):
    from sbm_data.loaders import voteview

    clock = lambda: people.execute("SELECT count(*) FROM vote_event").fetchone()[0]
    result = voteview.load(people, tmp_path / "archive", 95, "house", base_url=site[1], until=1, clock=clock)

    assert result == {"roll calls": 1}
    assert load(people, site, tmp_path, 95, "house") == {"roll calls": 2}
