"""The record's answers to a fixed set of questions, as cards (sbm_data/cards.py, scripts/cards.py).

A card is one fact from the public record with the link to its source and when the store last had an answer from that
source. becs, the co-host, asks these questions through the command and never opens the database. An answer has the
writers' fact sheet's shape, so the writers' checker reads it as it reads a sheet."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

import pytest

from conftest import FIXTURES, ROOT, ROSTER, SOURCES
from test_govinfo_bills import publish

VOTE = "us-119-1-h-1"
STAMP = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ")


@pytest.fixture
def record(con, web, tmp_path):
    """The sample roster, the sample bills from GovInfo, and the sample roll calls, each loaded as the build loads it."""
    from sbm_data import build
    from sbm_data.loaders import govinfo_bills, roll_calls

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    publish(web[0])
    govinfo_bills.load(con, tmp_path / "archive", 119, base_url=web[1])
    shutil.copytree(FIXTURES / "votes", web[0], dirs_exist_ok=True)
    roll_calls.load(con, tmp_path / "archive", 119, 1, house_url=web[1], senate_url=web[1], delay=0, senate_delay=0)
    return con


def ask(con, form, key, **options):
    """Returns the record's answer to one question."""
    from sbm_data import cards

    return cards.ask(con, form, key, **options)


def facts(answer):
    """Returns an answer's facts by id."""
    return {fact["id"]: fact for fact in answer["facts"]}


def sponsor(con, bill_id):
    """Returns (id, name) of the sponsor the record holds for a bill."""
    return con.execute("SELECT p.id, p.name FROM bill b JOIN person p ON p.id = b.sponsor_id WHERE b.id = %s", (bill_id,)).fetchone()


def voter(con):
    """Returns the id of a member the sample roll calls list on more than one vote."""
    return con.execute("""SELECT person_id FROM vote_position GROUP BY person_id HAVING count(*) > 1
                          ORDER BY count(*) DESC, person_id LIMIT 1""").fetchone()[0]


def test_a_bills_cards_give_its_number_title_sponsor_and_where_it_stands(record):
    found = facts(ask(record, "bill", "us-119-hr-1"))
    identifier, title, page, step = record.execute("""
        SELECT b.identifier, coalesce(b.title, b.short_title), b.url, s.step_name
        FROM bill b JOIN bill_status s ON s.bill_id = b.id WHERE b.id = 'us-119-hr-1'""").fetchone()
    person, name = sponsor(record, "us-119-hr-1")
    assert ask(record, "bill", "us-119-hr-1")["story"] == {"kind": "bill", "id": "us-119-hr-1"}
    assert (found["bill"]["value"], found["title"]["value"], found["sponsor"]["value"], found["step"]["value"]) == (identifier, title, name, step)
    assert found["sponsor"]["ref"] == {"form": "member", "key": person}
    assert {found[key]["source"] for key in ("bill", "title", "sponsor", "step")} == {page}


def test_a_bill_introduced_under_another_name_is_named_by_its_current_title_on_its_card_and_in_a_topic(record):
    from sbm_data import editorial

    record.execute("UPDATE bill SET title = 'The Current Title Act', short_title = 'The Introduced Name Act' WHERE id = 'us-119-hr-1'")
    editorial.open_topic(record, "budget", "The War Over Budget", "A. Made-up Editor")
    editorial.add_topic_bill(record, "budget", "us-119-hr-1", "A. Made-up Editor")
    identifier = record.execute("SELECT identifier FROM bill WHERE id = 'us-119-hr-1'").fetchone()[0]
    assert facts(ask(record, "bill", "us-119-hr-1"))["title"]["value"] == "The Current Title Act"
    assert facts(ask(record, "topic", "budget"))["bill_us-119-hr-1"]["value"] == f"{identifier}: The Current Title Act"


def test_a_bill_with_a_summary_has_a_card_saying_what_it_does_without_markup(record):
    summary = facts(ask(record, "bill", "us-119-hr-1"))["summary"]["value"]
    assert summary and "<" not in summary


def test_a_bill_the_record_holds_no_summary_for_has_no_card_saying_what_it_does(record):
    assert record.execute("SELECT summary FROM bill WHERE id = 'us-119-hr-2'").fetchone()[0] is None
    assert "summary" not in facts(ask(record, "bill", "us-119-hr-2"))


def test_a_bill_the_record_holds_no_page_for_is_linked_to_its_sources_own_address(record):
    record.execute("UPDATE bill SET url = NULL WHERE id = 'us-119-hr-2'")
    dataset = record.execute("SELECT s.url FROM bill b JOIN source s ON s.id = b.source_id WHERE b.id = 'us-119-hr-2'").fetchone()[0]
    assert dataset and record.execute("SELECT url FROM bill WHERE id = 'us-119-hr-2'").fetchone()[0] is None
    found = ask(record, "bill", "us-119-hr-2")["facts"]
    assert found and {fact["source"] for fact in found} == {dataset}
    assert {"form": "bill", "key": "us-119-hr-2"} in [fact["ref"] for fact in ask(record, "search", "HR 2")["facts"]]


def test_a_bills_cards_point_to_each_roll_call_on_it(record):
    held = sorted(row[0] for row in record.execute("SELECT id FROM vote_event WHERE bill_id = 'us-119-hr-1'"))
    found = ask(record, "bill", "us-119-hr-1")["facts"]
    assert held
    assert sorted(fact["ref"]["key"] for fact in found if fact.get("ref", {}).get("form") == "roll_call") == held


def test_a_roll_calls_cards_are_the_writers_fact_sheet_each_with_its_sources_date(record):
    from sbm_data import writers

    answer = ask(record, "roll_call", VOTE)
    sheet = writers.fact_sheet(record, VOTE)
    assert [{key: fact[key] for key in ("id", "label", "value", "source")} for fact in answer["facts"]] == sheet["facts"]
    assert answer["people"] == sheet["people"]
    assert all(STAMP.fullmatch(fact["as_of"]) for fact in answer["facts"])


def test_a_members_cards_give_their_office_place_and_party_from_the_latest_term_they_have_taken_up(record):
    person, name = sponsor(record, "us-119-hr-1")
    assert record.execute("SELECT count(*) FROM term WHERE person_id = %s AND status = 'elect'", (person,)).fetchone()[0]
    office, place, party, source = record.execute("""
        SELECT t.office, j.name, t.party, s.url FROM term t
        LEFT JOIN jurisdiction j ON j.id = t.jurisdiction_id LEFT JOIN source s ON s.id = t.source_id
        WHERE t.person_id = %s AND t.status <> 'elect' ORDER BY t.start_date DESC LIMIT 1""", (person,)).fetchone()
    answer = ask(record, "member", person)
    found = facts(answer)
    assert answer["story"] == {"kind": "member", "id": person}
    assert (found["name"]["value"], found["office"]["value"], found["place"]["value"], found["party"]["value"]) == (name, office, place, party)
    assert {fact["source"] for fact in answer["facts"]} == {source}


def test_a_card_from_a_source_the_store_logs_no_download_for_has_no_date(record):
    person, _ = sponsor(record, "us-119-hr-1")
    found = ask(record, "member", person)["facts"]
    assert found and all(fact["as_of"] is None for fact in found)


def test_a_members_votes_are_their_answers_newest_first_each_pointing_to_its_roll_call(record):
    person = voter(record)
    held = dict(record.execute("SELECT vote_event_id, option FROM vote_position WHERE person_id = %s", (person,)).fetchall())
    answer = ask(record, "votes", person)
    found = {fact["ref"]["key"]: fact["value"] for fact in answer["facts"]}
    dates = [record.execute("SELECT date FROM vote_event WHERE id = %s", (fact["ref"]["key"],)).fetchone()[0] for fact in answer["facts"]]
    assert found == held
    assert dates == sorted(dates, reverse=True)
    assert all(fact["ref"]["form"] == "roll_call" for fact in answer["facts"])


def test_a_members_votes_can_be_kept_to_one_bill_and_to_the_newest_few(record):
    person = voter(record)
    on_bill = {row[0] for row in record.execute("""SELECT vp.vote_event_id FROM vote_position vp JOIN vote_event ve ON ve.id = vp.vote_event_id
                                                   WHERE vp.person_id = %s AND ve.bill_id = 'us-119-hr-1'""", (person,))}
    assert {fact["ref"]["key"] for fact in ask(record, "votes", person, bill="us-119-hr-1")["facts"]} == on_bill
    assert len(ask(record, "votes", person, limit=1)["facts"]) == 1


def test_a_topics_cards_give_its_dated_fact_with_its_own_link_and_each_bill_in_it(record):
    from sbm_data import editorial

    editor = "A. Made-up Editor"
    editorial.open_topic(record, "budget", "The War Over Budget", editor)
    editorial.set_topic_date(record, "budget", "2026-01-30", "Funding runs out", "https://example.org/deadline", editor)
    editorial.add_topic_bill(record, "budget", "us-119-hr-1", editor)
    answer = ask(record, "topic", "budget")
    found = facts(answer)
    assert answer["story"] == {"kind": "topic", "id": "budget", "name": "The War Over Budget"}
    assert (found["key_date"]["value"], found["key_date"]["label"], found["key_date"]["source"]) == ("January 30, 2026", "Funding runs out", "https://example.org/deadline")
    assert [fact["ref"] for fact in answer["facts"] if "ref" in fact] == [{"form": "bill", "key": "us-119-hr-1"}]


def test_a_search_finds_bills_by_number_or_by_words_in_the_title(record):
    by_number = ask(record, "search", "HR 1")["facts"]
    by_words = ask(record, "search", "roads")["facts"]
    assert by_number[0]["ref"] == {"form": "bill", "key": "us-119-hr-1"}
    assert {"form": "bill", "key": "us-119-hr-1"} in [fact["ref"] for fact in by_words]


def test_a_search_finds_a_bill_by_either_of_its_names_and_shows_its_current_title(record):
    record.execute("UPDATE bill SET title = 'The Current Title Act', short_title = 'The Introduced Name Act' WHERE id = 'us-119-hr-1'")
    identifier = record.execute("SELECT identifier FROM bill WHERE id = 'us-119-hr-1'").fetchone()[0]
    for words in ("current title", "introduced name"):
        found = {fact["ref"]["key"]: fact["value"] for fact in ask(record, "search", words)["facts"]}
        assert found.get("us-119-hr-1") == f"{identifier}: The Current Title Act", words


def test_a_search_that_matches_nothing_returns_no_cards(record):
    answer = ask(record, "search", "nothing in the record is called this")
    assert answer["facts"] == [] and answer["story"] == {"kind": "search", "id": "nothing in the record is called this"}


@pytest.mark.parametrize("form, key", [("bill", "us-119-hr-1"), ("roll_call", VOTE), ("search", "roads")])
def test_every_card_from_a_logged_source_carries_its_link_and_when_that_source_last_answered(record, form, key):
    found = ask(record, form, key)["facts"]
    assert found
    assert all(fact["source"].startswith("http") for fact in found)
    assert all(STAMP.fullmatch(fact["as_of"]) for fact in found)


def test_a_votes_date_is_its_sources_latest_answered_request_and_a_failed_request_does_not_move_it(record):
    stamp = lambda: facts(ask(record, "roll_call", VOTE))["yea"]["as_of"]
    log = lambda when, status: record.execute("""INSERT INTO fetch_log (source_id, url, requested_at, status)
                                                VALUES ('house-clerk-votes', 'https://example.org/x', %s, %s)""", (when, status))
    before = stamp()
    log("2099-01-01T00:00:00Z", 503)
    log("2099-01-02T00:00:00Z", None)
    assert stamp() == before
    log("2099-01-03T00:00:00Z", 304)
    assert stamp() == "2099-01-03T00:00:00Z"


@pytest.mark.parametrize("form, key", [("bill", "us-119-hr-99999"), ("roll_call", "us-119-1-h-9999"), ("member", "X000000"),
                                       ("votes", "X000000"), ("topic", "no-such-topic")])
def test_an_id_the_record_does_not_hold_is_named_in_the_error(record, form, key):
    with pytest.raises(LookupError, match=key):
        ask(record, form, key)


def test_the_writers_checker_reads_an_answer_as_it_reads_a_fact_sheet(record):
    from sbm_data import writers

    answer = ask(record, "bill", "us-119-hr-1")
    title = facts(answer)["title"]["value"]
    draft = lambda body: {"headline": "A bill", "summary": "A bill.", "body": body, "sources": [{"says": body, "fact": "title"}]}
    assert writers.check(draft(f"The bill is called {title}."), answer) == []
    assert writers.check(draft(f"The bill is called {title}, and 999 members back it."), answer)


@pytest.fixture
def reader(record, database_url):
    """A second connection to the loaded store, read-only as the command sets it; closed even when a test fails."""
    from sbm_data import db

    record.commit()
    con = db.connect(database_url, read_only=True)
    yield con
    con.close()


def test_every_question_is_answered_on_a_connection_that_cannot_write(record, reader):
    import psycopg
    from sbm_data import editorial

    editorial.open_topic(record, "budget", "The War Over Budget", "A. Made-up Editor")
    editorial.add_topic_bill(record, "budget", "us-119-hr-1", "A. Made-up Editor")
    record.commit()
    with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
        reader.execute("INSERT INTO source (id, name) VALUES ('made-up', 'A made-up source')")
    reader.rollback()
    person = voter(record)
    for form, key in (("bill", "us-119-hr-1"), ("roll_call", VOTE), ("member", person), ("votes", person), ("topic", "budget"), ("search", "roads")):
        assert ask(reader, form, key)["facts"], form


def test_the_command_prints_the_cards_as_json_and_names_an_id_it_does_not_hold(record, database_url):
    run = lambda *args: subprocess.run([sys.executable, "scripts/cards.py", *args], cwd=ROOT, capture_output=True, text=True,
                                       env={**os.environ, "SBM_DATABASE_URL": database_url})
    found = run("bill", "us-119-hr-1")
    missing = run("bill", "us-119-hr-99999")
    few = run("votes", voter(record), "--limit", "1")
    assert found.returncode == 0 and json.loads(found.stdout)["story"] == {"kind": "bill", "id": "us-119-hr-1"}
    assert missing.returncode == 1 and "us-119-hr-99999" in missing.stderr and missing.stdout == ""
    assert few.returncode == 0 and len(json.loads(few.stdout)["facts"]) == 1


def test_the_command_changes_nothing_when_the_stores_schema_is_not_this_checkouts(record, database_url):
    checkout = hashlib.sha256((ROOT / "db" / "schema.sql").read_text().encode()).hexdigest()
    record.execute("UPDATE schema_applied SET sha256 = 'an-older-schema'")
    record.commit()
    run = subprocess.run([sys.executable, "scripts/cards.py", "bill", "us-119-hr-1"], cwd=ROOT, capture_output=True, text=True,
                         env={**os.environ, "SBM_DATABASE_URL": database_url})
    assert run.returncode != 0 and run.stdout == ""
    assert "an-older-schema" in run.stderr and checkout in run.stderr
    assert record.execute("SELECT sha256 FROM schema_applied").fetchone() == ("an-older-schema",)
