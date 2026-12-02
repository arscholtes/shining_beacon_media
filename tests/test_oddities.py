"""Odd parts of the record, each noted once in the review queue for a person to close (sbm_data/editorial.py)."""
import os
import shutil
import subprocess
import sys

import pytest

from conftest import FIXTURES, ROOT, ROSTER, SOURCES

REVIEWER = "Test Editor"


@pytest.fixture
def people(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    return con


@pytest.fixture
def odd_record(people, web, tmp_path):
    """Loads the fixture votes with a voter nobody matches (House vote 1), Senate totals that disagree with the member rows
    (Senate vote 1), and the Senate's secret-session vote (116-2 vote 216). Returns the connection."""
    from sbm_data.loaders import roll_calls

    shutil.copytree(FIXTURES / "votes", web[0], dirs_exist_ok=True)
    house = web[0] / "evs/2025/roll001.xml"
    house.write_text(house.read_text().replace('name-id="H000001"', 'name-id="Z999999"'))
    senate = web[0] / "legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml"
    senate.write_text(senate.read_text().replace("<yeas>1</yeas>", "<yeas>2</yeas>"))
    assert 'name-id="Z999999"' in house.read_text() and "<yeas>2</yeas>" in senate.read_text()
    roll_calls.load(people, tmp_path / "archive", 119, 1, house_url=web[1], senate_url=web[1], delay=0, senate_delay=0)
    roll_calls.load(people, tmp_path / "archive", 116, 2, senate_url=web[1], senate_delay=0, chambers=("senate",))
    return people


def items(con):
    return con.execute("SELECT key, status FROM review_item WHERE kind = 'source_oddity' ORDER BY key").fetchall()


def test_each_oddity_in_the_store_becomes_one_review_item_once(odd_record):
    from sbm_data import editorial

    assert editorial.note_oddities(odd_record) == {"totals_differ": 1, "listed_voter": 1, "source_note": 1}
    assert items(odd_record) == [("listed_voter:bioguide:Z999999", "pending"), ("source_note:us-116-2-s-216", "pending"),
                                 ("totals_differ:us-119-1-s-1", "pending")]
    assert editorial.note_oddities(odd_record) == {}


def test_a_note_links_the_source_file_and_our_saved_copy(odd_record):
    from sbm_data import editorial

    editorial.note_oddities(odd_record)
    url, fetch_id, proposed = odd_record.execute(
        "SELECT source_url, source_fetch_id, proposed FROM review_item WHERE key = 'totals_differ:us-119-1-s-1'").fetchone()
    assert url.endswith("/vote1191/vote_119_1_00001.xml")
    assert fetch_id == odd_record.execute("SELECT max(id) FROM fetch_log WHERE url = %s AND status = 200", (url,)).fetchone()[0]
    assert proposed["stated_totals"] == {"yea": 2, "nay": 0, "present": 0, "not_voting": 0}
    assert proposed["vote_event_id"] == "us-119-1-s-1" and proposed["what"]


def test_voteviews_differing_counts_are_one_note_per_congress_and_chamber(people, web, tmp_path):
    from sbm_data import editorial
    from sbm_data.loaders import voteview

    shutil.copytree(FIXTURES / "voteview", web[0], dirs_exist_ok=True)
    path = web[0] / "static/data/out/rollcalls/H095_rollcalls.csv"
    text = path.read_text().replace("95,House,2,1977-01-04,,,,1,1,", "95,House,2,1977-01-04,,,,2,1,").replace(
        "95,House,9,1977-02-02,,,,0,0,", "95,House,9,1977-02-02,,,,1,0,")
    path.write_text(text)
    assert ",,,,2,1," in text and ",,,,1,0," in text
    voteview.load(people, tmp_path / "archive", 95, "house", base_url=web[1])

    assert editorial.note_oddities(people) == {"voteview_counts_differ": 1}
    proposed = people.execute("SELECT proposed FROM review_item WHERE key = 'voteview_counts_differ:95:us-house'").fetchone()[0]
    assert proposed["vote_event_ids"] == ["us-95-h-v2", "us-95-h-v9"]


def test_a_person_closes_a_note_with_what_was_done_and_it_stays_closed(odd_record):
    from sbm_data import editorial

    editorial.note_oddities(odd_record)
    item = odd_record.execute("SELECT id FROM review_item WHERE key = 'totals_differ:us-119-1-s-1'").fetchone()[0]
    editorial.resolve(odd_record, item, REVIEWER, "kept as published")

    assert odd_record.execute("SELECT status, decided_by, decision_note FROM review_item WHERE id = %s", (item,)).fetchone() == (
        "approved", REVIEWER, "kept as published")
    assert editorial.note_oddities(odd_record) == {}


def test_closing_a_note_needs_a_reviewer_and_what_was_done(odd_record):
    from sbm_data import editorial

    editorial.note_oddities(odd_record)
    item = odd_record.execute("SELECT id FROM review_item WHERE key = 'source_note:us-116-2-s-216'").fetchone()[0]
    with pytest.raises(ValueError):
        editorial.resolve(odd_record, item, "", "kept as published")
    with pytest.raises(ValueError):
        editorial.resolve(odd_record, item, REVIEWER, "")


def test_a_source_oddity_cannot_be_approved_as_a_stated_position(odd_record):
    from sbm_data import editorial

    editorial.note_oddities(odd_record)
    item = odd_record.execute("SELECT id FROM review_item WHERE kind = 'source_oddity' LIMIT 1").fetchone()[0]
    with pytest.raises(ValueError, match="source_oddity"):
        editorial.approve(odd_record, item, REVIEWER)


def test_collect_notes_new_oddities_after_loading(database_url, tmp_path):
    result = subprocess.run([sys.executable, "scripts/collect.py", "history", "--congress", "102", "--oldest", "101",
                             "--minutes", "0", "--record", str(tmp_path / "history.json")],
                            cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert "new oddities: {}" in result.stdout


def age(con, key, days):
    con.execute("UPDATE review_item SET created_at = now() - make_interval(days => %s) WHERE key = %s", (days, key))


def test_notes_pending_longer_than_a_week_are_listed_by_kind_with_the_oldest_day(odd_record):
    from sbm_data import editorial

    editorial.note_oddities(odd_record)
    age(odd_record, "listed_voter:bioguide:Z999999", 8)
    age(odd_record, "source_note:us-116-2-s-216", 10)

    assert [(kind, pending) for kind, pending, _ in editorial.waiting(odd_record)] == [("listed_voter", 1), ("source_note", 1)]
    oldest = odd_record.execute("SELECT (now() - interval '10 days')::date::text").fetchone()[0]
    assert dict((kind, day) for kind, _, day in editorial.waiting(odd_record))["source_note"] == oldest


def test_a_closed_note_is_not_waiting(odd_record):
    from sbm_data import editorial

    editorial.note_oddities(odd_record)
    age(odd_record, "source_note:us-116-2-s-216", 10)
    item = odd_record.execute("SELECT id FROM review_item WHERE key = 'source_note:us-116-2-s-216'").fetchone()[0]
    editorial.resolve(odd_record, item, "Test Reviewer", "kept as published")

    assert editorial.waiting(odd_record) == []


def test_positions_waiting_says_nothing_until_a_note_has_waited_a_week_then_names_them(odd_record, database_url):
    from sbm_data import editorial

    editorial.note_oddities(odd_record)
    odd_record.commit()
    run = lambda: subprocess.run([sys.executable, "scripts/positions.py", "waiting"], cwd=ROOT,
                                 env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True)

    quiet = run()
    age(odd_record, "listed_voter:bioguide:Z999999", 8)
    odd_record.commit()
    loud = run()

    assert (quiet.returncode, quiet.stdout) == (0, "")
    assert loud.returncode == 0 and "1 note on an odd part of the record has waited more than a week" in loud.stdout
    assert "listed_voter: 1" in loud.stdout and "positions.py resolve" in loud.stdout
