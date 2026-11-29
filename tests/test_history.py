"""Past Congresses loaded newest first, a slice of time at a time, by the loaders the collectors use (sbm_data/history.py)."""
import json
import os
import shutil
import subprocess
import sys
import urllib.error
import zipfile

import pytest

from conftest import FIXTURES, ROOT, ROSTER, SOURCES

TYPES = ("hr", "s", "hjres", "sjres", "hconres", "sconres", "hres", "sres")
VOTES = FIXTURES / "votes"


def publish(served, congresses, house=lambda congress, session, xml: xml):
    """Serve the fixture bills and votes where GovInfo, the Clerk and the Senate keep them, for each Congress.

    `house` may change a House file's text before it is served.
    """
    for congress in congresses:
        for t in TYPES:
            folder = served / "bulkdata" / "BILLSTATUS" / str(congress) / t
            folder.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(folder / f"BILLSTATUS-{congress}-{t}.zip", "w") as z:
                for f in sorted((FIXTURES / "billstatus" / t).glob("*.xml")):
                    z.writestr(f.name, f.read_text())
        for session in (1, 2):
            year = 2 * congress + 1786 + session
            evs = served / "evs" / str(year)
            evs.mkdir(parents=True)
            for roll in ("roll001.xml", "roll002.xml", "roll003.xml"):
                (evs / roll).write_text(house(congress, session, (VOTES / "evs" / "2025" / roll).read_text()))
            lists = served / "legislative" / "LIS" / "roll_call_lists"
            votes = served / "legislative" / "LIS" / "roll_call_votes" / f"vote{congress}{session}"
            lists.mkdir(parents=True, exist_ok=True)
            votes.mkdir(parents=True)
            shutil.copy(VOTES / "legislative/LIS/roll_call_lists/vote_menu_119_1.xml", lists / f"vote_menu_{congress}_{session}.xml")
            shutil.copy(VOTES / "legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml", votes / f"vote_{congress}_{session}_00001.xml")


@pytest.fixture
def people(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    return con


def run(con, web, tmp_path, newest, oldest, until=float("inf"), clock=lambda: 0):
    from sbm_data import history

    return history.run(con, tmp_path / "archive", newest, oldest, until, tmp_path / "history.json", clock=clock,
                       govinfo_url=web[1], house_url=web[1], senate_url=web[1], voteview_url=web[1], delay=0, senate_delay=0)


def requested(con):
    return [r[0] for r in con.execute("SELECT url FROM fetch_log ORDER BY id")]


def first(urls, part):
    return next(i for i, u in enumerate(urls) if part in u)


def votes(con, congress, body):
    return con.execute("SELECT count(*) FROM vote_event WHERE congress = %s AND body_id = %s", (congress, body)).fetchone()[0]


def test_past_congresses_load_newest_first_with_bills_before_roll_calls(people, web, tmp_path):
    publish(web[0], (109, 108))
    result = run(people, web, tmp_path, 109, 108)

    urls = requested(people)
    assert first(urls, "BILLSTATUS/109/") < first(urls, "/evs/2005/") < first(urls, "BILLSTATUS/108/") < first(urls, "/evs/2003/")
    assert [votes(people, c, b) for c in (109, 108) for b in ("us-house", "us-senate")] == [4, 2, 4, 2]
    assert people.execute("SELECT bill_id FROM vote_event WHERE id = 'us-108-1-h-1'").fetchone() == ("us-108-hr-1",)
    assert result["stopped"] == "done" and result["failed"] == {}


def test_before_2003_neither_govinfo_nor_the_clerk_is_asked(people, web, tmp_path):
    publish(web[0], (107,))
    run(people, web, tmp_path, 107, 107)

    urls = requested(people)
    assert not [u for u in urls if "BILLSTATUS" in u or "/evs/" in u]
    assert votes(people, 107, "us-senate") == 2


def test_voteviews_parts_come_after_the_chambers_own_newest_first():
    from sbm_data import history

    assert [p[0] for p in history.parts(108, 100)] == [
        "108 bills", "108-1 House", "108-1 Senate", "108-2 House", "108-2 Senate",
        "107-1 Senate", "107-2 Senate", "106-1 Senate", "106-2 Senate", "105-1 Senate", "105-2 Senate", "104-1 Senate", "104-2 Senate",
        "103-1 Senate", "103-2 Senate", "102-1 Senate", "102-2 Senate", "101-1 Senate", "101-2 Senate",
        "107 House, Voteview", "106 House, Voteview", "105 House, Voteview", "104 House, Voteview", "103 House, Voteview",
        "102 House, Voteview", "101 House, Voteview", "100 House, Voteview", "100 Senate, Voteview"]


def test_before_1989_both_chambers_load_from_voteview(people, web, tmp_path):
    shutil.copytree(FIXTURES / "voteview", web[0], dirs_exist_ok=True)
    result = run(people, web, tmp_path, 95, 95)

    assert result["loaded"] == ["95 House, Voteview", "95 Senate, Voteview"] and result["failed"] == {}
    assert votes(people, 95, "us-house") == 2 and votes(people, 95, "us-senate") == 1


def test_a_part_with_an_unknown_voter_is_recorded_and_the_rest_still_loads(people, web, tmp_path):
    unknown = lambda congress, session, xml: xml.replace("H000001", "Z999999") if (congress, session) == (109, 1) else xml
    publish(web[0], (109, 108), house=unknown)
    result = run(people, web, tmp_path, 109, 108)

    assert list(result["failed"]) == ["109-1 House"] and "Z999999" in result["failed"]["109-1 House"]
    assert votes(people, 109, "us-house") == 2 and votes(people, 109, "us-senate") == 2
    assert votes(people, 108, "us-house") == 4


def test_a_bill_file_the_loader_cannot_read_fails_only_its_congresss_bills(people, web, tmp_path):
    publish(web[0], (109, 108))
    senate_bills = web[0] / "bulkdata/BILLSTATUS/109/s/BILLSTATUS-109-s.zip"
    text = (FIXTURES / "billstatus/s/BILLSTATUS-119s1.xml").read_text()
    with zipfile.ZipFile(senate_bills, "w") as z:
        z.writestr("BILLSTATUS-119s1.xml", text.replace("<originChamber>Senate</originChamber>", "").replace("<originChamberCode>S</originChamberCode>", ""))
    assert "originChamber" not in zipfile.ZipFile(senate_bills).read("BILLSTATUS-119s1.xml").decode()

    result = run(people, web, tmp_path, 109, 108)

    assert list(result["failed"]) == ["109 bills"] and "BILLSTATUS-119s1.xml" in result["failed"]["109 bills"]
    assert votes(people, 109, "us-house") == 4 and votes(people, 109, "us-senate") == 2
    assert people.execute("SELECT count(*) FROM bill WHERE session = '108'").fetchone()[0] == 3


def test_a_part_failing_again_with_the_same_error_is_not_new(people, web, tmp_path):
    unknown = lambda congress, session, xml: xml.replace("H000001", "Z999999") if (congress, session) == (109, 1) else xml
    publish(web[0], (109,), house=unknown)
    first_run = run(people, web, tmp_path, 109, 109)
    again = run(people, web, tmp_path, 109, 109)

    assert list(first_run["new"]) == ["109-1 House"]
    assert list(again["failed"]) == ["109-1 House"] and again["new"] == {}


def test_a_part_failing_with_a_different_error_is_new(people, web, tmp_path):
    unknown = lambda congress, session, xml: xml.replace("H000001", "Z999999") if (congress, session) == (109, 1) else xml
    publish(web[0], (109,), house=unknown)
    run(people, web, tmp_path, 109, 109)
    served = web[0] / "evs" / "2005" / "roll001.xml"
    text = served.read_text()
    assert "Z999999" in text
    served.write_text(text.replace("Z999999", "Z888888"))
    changed = served.stat().st_mtime + 2
    os.utime(served, (changed, changed))
    again = run(people, web, tmp_path, 109, 109)

    assert "Z888888" in again["new"]["109-1 House"]


def test_a_network_error_stops_the_run(people, web, tmp_path):
    from sbm_data import history

    publish(web[0], (109,))
    with pytest.raises(urllib.error.URLError):
        history.run(people, tmp_path / "archive", 109, 109, float("inf"), tmp_path / "history.json",
                    govinfo_url=web[1], house_url=web[1], senate_url="http://127.0.0.1:9", delay=0)


def test_the_time_limit_stops_the_run_between_two_roll_calls(people, web, tmp_path):
    from sbm_data import history

    publish(web[0], (109,))
    clock = lambda: people.execute("SELECT count(*) FROM vote_event").fetchone()[0]
    result = run(people, web, tmp_path, 109, 109, until=1, clock=clock)

    assert result["stopped"] == "out of time"
    assert people.execute("SELECT id FROM vote_event").fetchall() == [("us-109-1-h-1",)]
    assert "109-1 House" not in history.status(people, tmp_path / "history.json", 109, 109)["done"]


def test_a_second_run_fetches_nothing_new_and_writes_nothing(people, web, tmp_path):
    from sbm_data import db

    publish(web[0], (109, 108))
    run(people, web, tmp_path, 109, 108)
    last = people.execute("SELECT max(id) FROM fetch_log").fetchone()[0]
    db.changed.clear()
    run(people, web, tmp_path, 109, 108)

    statuses = {r[0] for r in people.execute("SELECT status FROM fetch_log WHERE id > %s", (last,))}
    assert statuses == {304}
    assert dict(db.changed) == {}


def test_status_gives_counts_per_congress_and_the_failures(people, web, tmp_path):
    from sbm_data import history

    unknown = lambda congress, session, xml: xml.replace("H000001", "Z999999") if (congress, session) == (109, 1) else xml
    publish(web[0], (109, 108), house=unknown)
    run(people, web, tmp_path, 109, 108)
    status = history.status(people, tmp_path / "history.json", 109, 108)

    assert status["congresses"] == [(109, 3, 2, 2), (108, 3, 4, 2)]
    assert list(status["failed"]) == ["109-1 House"]
    assert len(status["done"]) == 9 and status["parts"] == 10


def test_the_history_runner_gives_the_senate_its_longer_pause(people, web, tmp_path, monkeypatch):
    from sbm_data import history
    from sbm_data.loaders import roll_calls

    publish(web[0], (109,))
    pauses = []
    monkeypatch.setattr(roll_calls.time, "sleep", pauses.append)
    history.run(people, tmp_path / "archive", 109, 109, float("inf"), tmp_path / "history.json",
                govinfo_url=web[1], house_url=web[1], senate_url=web[1], voteview_url=web[1])

    assert pauses == [1.0, 1.0, 5.0, 1.0, 1.0, 5.0]


def test_collect_history_status_prints_the_table(database_url, tmp_path):
    result = subprocess.run([sys.executable, "scripts/collect.py", "history", "--status", "--congress", "102", "--oldest", "101",
                             "--record", str(tmp_path / "history.json")],
                            cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert "102" in result.stdout and "101" in result.stdout
    assert "0 of 6 parts done" in result.stdout


def test_collect_history_reaches_back_to_the_first_congress_by_default(database_url, tmp_path):
    result = subprocess.run([sys.executable, "scripts/collect.py", "history", "--status", "--congress", "2",
                             "--record", str(tmp_path / "history.json")],
                            cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert "1789–1791" in result.stdout
    assert "0 of 4 parts done" in result.stdout


def test_collect_history_does_not_fail_again_on_a_part_already_failing(database_url, tmp_path):
    record = tmp_path / "history.json"
    failing = "403 Forbidden: https://www.senate.gov/legislative/LIS/roll_call_votes/vote1021/vote_102_1_00001.xml"
    record.write_text(json.dumps({"done": [], "failed": {"102-1 Senate": failing}}))
    result = subprocess.run([sys.executable, "scripts/collect.py", "history", "--congress", "102", "--oldest", "101",
                             "--minutes", "0", "--record", str(record)],
                            cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert "102-1 Senate" in result.stdout
