import os
import shutil
import subprocess
import sys
from collections import Counter

import pytest

from conftest import FIXTURES, ROOT, ROSTER, SOURCES
from test_govinfo_bills import publish


@pytest.fixture
def loaded(con, web, tmp_path):
    """People, the fixture bills and the fixture roll calls, all through their loaders. Returns a reload function."""
    from sbm_data import build
    from sbm_data.loaders import govinfo_bills, roll_calls

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    publish(web[0])
    shutil.copytree(FIXTURES / "votes", web[0], dirs_exist_ok=True)

    def reload():
        govinfo_bills.load(con, tmp_path / "archive", 119, base_url=web[1])
        roll_calls.load(con, tmp_path / "archive", 119, 1, house_url=web[1], senate_url=web[1], delay=0)
        con.commit()

    reload()
    return reload


def events(con):
    return con.execute("SELECT key, event_type, entity_type, entity_id, occurred_at FROM event ORDER BY key").fetchall()


def test_each_real_world_event_is_recorded_once_with_when_it_happened(con, loaded):
    from sbm_data.events import detect

    assert detect(con) == {"bill_introduced": 3, "became_law": 1, "vote_result": 3}
    assert events(con) == [
        ("became_law:us-119-hr-2", "became_law", "bill", "us-119-hr-2", "2025-06-01"),
        ("bill_introduced:us-119-hr-1", "bill_introduced", "bill", "us-119-hr-1", "2025-01-09"),
        ("bill_introduced:us-119-hr-2", "bill_introduced", "bill", "us-119-hr-2", "2025-01-10"),
        ("bill_introduced:us-119-s-1", "bill_introduced", "bill", "us-119-s-1", "2025-01-14"),
        ("vote_result:us-119-1-h-1", "vote_result", "vote_event", "us-119-1-h-1", "2025-02-11"),
        ("vote_result:us-119-1-h-2", "vote_result", "vote_event", "us-119-1-h-2", "2025-01-03"),
        ("vote_result:us-119-1-s-1", "vote_result", "vote_event", "us-119-1-s-1", "2025-01-09"),
    ]


def test_loading_the_same_files_again_creates_no_events(con, loaded):
    from sbm_data.events import detect

    detect(con)
    con.commit()
    noticed = con.execute("SELECT key, detected_at FROM event ORDER BY key").fetchall()

    loaded()

    assert detect(con) == {}
    assert con.execute("SELECT key, detected_at FROM event ORDER BY key").fetchall() == noticed


def test_a_flip_becomes_an_event_when_its_position_is_approved(con, loaded, web, tmp_path):
    from sbm_data import editorial
    from sbm_data.events import detect

    detect(con)
    (web[0] / "statement.html").write_text("<p>I will vote no.</p>")
    item = editorial.propose_position(con, tmp_path / "archive", {
        "person_id": "H000001", "bill_id": "us-119-hr-1", "position": "nay", "stated_at": "2025-02-01",
        "quote": "I will vote no.", "scope": "passage", "source_kind": "statement"}, f"{web[1]}/statement.html", "agent")
    assert detect(con) == {}

    editorial.approve(con, item, "editor one")

    assert detect(con) == {"said_not_voted": 1}
    assert con.execute("SELECT key, entity_type, entity_id, occurred_at FROM event WHERE event_type = 'said_not_voted'").fetchall() == [
        ("said_not_voted:us-119-1-h-1:H000001", "person", "H000001", "2025-02-11")]


def test_a_run_that_wrote_no_bills_or_roll_calls_does_not_look_for_their_events(con, loaded):
    from sbm_data.events import detect

    assert detect(con, Counter()) == {}
    assert events(con) == []


def test_a_run_that_wrote_bills_looks_for_bill_events_and_not_roll_call_ones(con, loaded):
    from sbm_data.events import detect

    assert detect(con, Counter({"bill": 3})) == {"bill_introduced": 3, "became_law": 1}
    assert detect(con, Counter({"vote_event": 3})) == {"vote_result": 3}


def test_an_approved_flip_becomes_an_event_whatever_the_run_wrote(con, loaded, web, tmp_path):
    from sbm_data import editorial
    from sbm_data.events import detect

    (web[0] / "statement.html").write_text("<p>I will vote no.</p>")
    item = editorial.propose_position(con, tmp_path / "archive", {
        "person_id": "H000001", "bill_id": "us-119-hr-1", "position": "nay", "stated_at": "2025-02-01",
        "quote": "I will vote no.", "scope": "passage", "source_kind": "statement"}, f"{web[1]}/statement.html", "agent")
    editorial.approve(con, item, "editor one")

    assert detect(con, Counter()) == {"said_not_voted": 1}


def test_the_sweep_records_every_event_the_store_shows(con, loaded, database_url):
    sweep = subprocess.run([sys.executable, "scripts/collect.py", "detect"], cwd=ROOT, capture_output=True, text=True,
                           env={**os.environ, "SBM_DATABASE_URL": database_url})
    assert sweep.returncode == 0, sweep.stdout + sweep.stderr
    assert [key for key, *_ in events(con)] == [
        "became_law:us-119-hr-2", "bill_introduced:us-119-hr-1", "bill_introduced:us-119-hr-2", "bill_introduced:us-119-s-1",
        "vote_result:us-119-1-h-1", "vote_result:us-119-1-h-2", "vote_result:us-119-1-s-1"]
