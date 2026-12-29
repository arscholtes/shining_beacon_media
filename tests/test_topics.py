"""Topics: a sustained story an editor opens, the bills they say belong to it, and its one dated fact (sbm_data/editorial.py)."""
import os
import subprocess
import sys

import pytest

from conftest import ROOT, ROSTER, SOURCES


@pytest.fixture
def record(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("""INSERT INTO bill (id, body_id, session, identifier, title) VALUES
                   ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A test funding bill'),
                   ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'A second test funding bill')""")
    con.commit()
    return con


def opened(con, editor="A. Made-up Editor"):
    from sbm_data import editorial

    return editorial.open_topic(con, "budget", "The War Over Budget", editor, kicker="Art. I, Sec. 9", line="A test line.")


def bills(con):
    return [row[0] for row in con.execute("SELECT bill_id FROM topic_bill WHERE topic_id = 'budget' ORDER BY bill_id")]


def test_an_editor_opens_a_topic_and_says_which_bills_belong_to_it(record):
    from sbm_data import editorial

    opened(record)
    editorial.add_topic_bill(record, "budget", "us-119-hr-1", "A. Made-up Editor")
    editorial.add_topic_bill(record, "budget", "us-119-hr-2", "B. Made-up Editor")

    assert record.execute("SELECT name, kicker, line, opened_by, closed_at FROM topic WHERE id = 'budget'").fetchone() == (
        "The War Over Budget", "Art. I, Sec. 9", "A test line.", "A. Made-up Editor", None)
    assert record.execute("SELECT bill_id, added_by FROM topic_bill ORDER BY bill_id").fetchall() == [
        ("us-119-hr-1", "A. Made-up Editor"), ("us-119-hr-2", "B. Made-up Editor")]


@pytest.mark.parametrize("editor", ["", None])
def test_nothing_about_a_topic_changes_without_a_named_editor(record, editor):
    from sbm_data import editorial

    with pytest.raises(ValueError):
        opened(record, editor=editor)
    opened(record)
    for change in (lambda: editorial.add_topic_bill(record, "budget", "us-119-hr-1", editor),
                   lambda: editorial.set_topic_date(record, "budget", "2026-12-11", "Funding runs through", "https://example.org/law", editor),
                   lambda: editorial.close_topic(record, "budget", editor)):
        with pytest.raises(ValueError):
            change()
    assert bills(record) == []


def test_a_topic_that_is_already_open_is_not_opened_again(record):
    opened(record)
    with pytest.raises(ValueError):
        opened(record)


def test_a_topic_holds_only_bills_the_record_holds(record):
    from sbm_data import editorial

    opened(record)
    with pytest.raises(ValueError):
        editorial.add_topic_bill(record, "budget", "us-119-hr-999", "A. Made-up Editor")
    with pytest.raises(ValueError):
        editorial.add_topic_bill(record, "no-such-topic", "us-119-hr-1", "A. Made-up Editor")


def test_adding_the_same_bill_twice_keeps_one_row_and_its_first_editor(record):
    from sbm_data import editorial

    opened(record)
    editorial.add_topic_bill(record, "budget", "us-119-hr-1", "A. Made-up Editor")
    editorial.add_topic_bill(record, "budget", "us-119-hr-1", "B. Made-up Editor")
    assert record.execute("SELECT bill_id, added_by FROM topic_bill").fetchall() == [("us-119-hr-1", "A. Made-up Editor")]


def test_a_topics_date_is_a_real_date_with_a_label_and_the_link_it_comes_from(record):
    from sbm_data import editorial

    opened(record)
    for date, label, source in (("2026-13-45", "Funding runs through", "https://example.org/law"),
                                ("2026-12-11", "", "https://example.org/law"), ("2026-12-11", "Funding runs through", "a rumour")):
        with pytest.raises(ValueError):
            editorial.set_topic_date(record, "budget", date, label, source, "A. Made-up Editor")
    editorial.set_topic_date(record, "budget", "2026-12-11", "Funding runs through", "https://example.org/law", "A. Made-up Editor")
    assert record.execute("SELECT key_date, key_date_label, key_date_source FROM topic WHERE id = 'budget'").fetchone() == (
        "2026-12-11", "Funding runs through", "https://example.org/law")


@pytest.mark.parametrize("typed", ["20261211", "2026-W50-5", "2026-12-11T00:00:00"])
def test_a_topics_date_is_stored_in_one_form_however_it_was_typed(record, typed):
    from sbm_data import editorial

    opened(record)
    editorial.set_topic_date(record, "budget", typed, "Funding runs through", "https://example.org/law", "A. Made-up Editor")
    assert record.execute("SELECT key_date FROM topic WHERE id = 'budget'").fetchone() == ("2026-12-11",)


def test_a_closed_topic_gains_no_bills(record):
    from sbm_data import editorial

    opened(record)
    editorial.add_topic_bill(record, "budget", "us-119-hr-1", "A. Made-up Editor")
    editorial.close_topic(record, "budget", "A. Made-up Editor")
    with pytest.raises(ValueError):
        editorial.add_topic_bill(record, "budget", "us-119-hr-2", "A. Made-up Editor")
    assert bills(record) == ["us-119-hr-1"]
    assert record.execute("SELECT closed_at IS NOT NULL FROM topic WHERE id = 'budget'").fetchone() == (True,)


def test_the_command_refuses_to_act_without_an_editors_name(record, database_url):
    run = lambda *args, editor=None: subprocess.run(
        [sys.executable, "scripts/topics.py", *args], cwd=ROOT, capture_output=True, text=True,
        env={**{k: v for k, v in os.environ.items() if k != "SBM_EDITOR"}, "SBM_DATABASE_URL": database_url,
             **({"SBM_EDITOR": editor} if editor else {})})

    assert run("open", "budget", "--name", "The War Over Budget").returncode != 0
    assert run("open", "budget", "--name", "The War Over Budget", editor="A. Made-up Editor").returncode == 0
    assert run("add", "budget", "us-119-hr-1", editor="A. Made-up Editor").returncode == 0
    listed = run("list", "budget")
    assert listed.returncode == 0 and "H.R. 1" in listed.stdout and "A. Made-up Editor" in listed.stdout


STRIKE = {"day": "2026-11-20", "time": "01:57", "says": "A made-up strike hits a made-up port.", "by": "A. Made-up General, via Example News",
          "source": "https://example.org/strike", "war_powers": "hostilities"}
ANSWER = {"day": "2026-11-20", "says": "The made-up country asks for a meeting.", "by": "Example Wire", "source": "https://example.org/answer"}
UNKNOWN = {"unknown": "How much was destroyed. No independent check yet."}


def facts(con):
    return con.execute("""SELECT day, clock, says, said_by, source_url, war_powers_step, added_by FROM topic_fact
                          WHERE withdrawn_at IS NULL ORDER BY id""").fetchall()


def test_an_editor_adds_what_is_known_each_with_who_says_it_and_a_link_and_what_is_not(record):
    from sbm_data import editorial

    opened(record)
    assert len(editorial.add_topic_facts(record, "budget", [STRIKE, ANSWER, UNKNOWN], "A. Made-up Editor")) == 3
    assert facts(record) == [
        ("2026-11-20", "01:57", STRIKE["says"], STRIKE["by"], STRIKE["source"], "hostilities", "A. Made-up Editor"),
        ("2026-11-20", None, ANSWER["says"], ANSWER["by"], ANSWER["source"], None, "A. Made-up Editor"),
        (None, None, UNKNOWN["unknown"], None, None, None, "A. Made-up Editor")]


@pytest.mark.parametrize("wrong", [
    {**STRIKE, "by": ""}, {**STRIKE, "source": "a rumour"}, {**STRIKE, "says": " "}, {**STRIKE, "day": "2026-13-45"}, {**STRIKE, "time": "25:00"},
    {**STRIKE, "time": None}, {**STRIKE, "war_powers": "a guess"}, {"unknown": ""}, {**UNKNOWN, "source": "https://example.org/x"}, {**ANSWER, "sorce": "a typo"}])
def test_a_list_holding_one_fact_that_breaks_a_rule_stores_nothing(record, wrong):
    from sbm_data import editorial

    opened(record)
    with pytest.raises(ValueError):
        editorial.add_topic_facts(record, "budget", [ANSWER, wrong], "A. Made-up Editor")
    assert facts(record) == []


def test_facts_need_a_named_editor_and_an_open_topic(record):
    from sbm_data import editorial

    opened(record)
    with pytest.raises(ValueError):
        editorial.add_topic_facts(record, "budget", [STRIKE], "")
    editorial.close_topic(record, "budget", "A. Made-up Editor")
    with pytest.raises(ValueError):
        editorial.add_topic_facts(record, "budget", [STRIKE], "A. Made-up Editor")
    assert facts(record) == []


def test_adding_the_same_list_again_adds_nothing(record):
    from sbm_data import editorial

    opened(record)
    editorial.add_topic_facts(record, "budget", [STRIKE, UNKNOWN], "A. Made-up Editor")
    assert editorial.add_topic_facts(record, "budget", [STRIKE, UNKNOWN, ANSWER], "B. Made-up Editor") == [3]
    assert [row[-1] for row in facts(record)] == ["A. Made-up Editor", "A. Made-up Editor", "B. Made-up Editor"]


def test_one_fact_at_a_time_starts_the_war_powers_clock(record):
    from sbm_data import editorial

    opened(record)
    editorial.add_topic_facts(record, "budget", [STRIKE], "A. Made-up Editor")
    with pytest.raises(ValueError):
        editorial.add_topic_facts(record, "budget", [{**STRIKE, "time": "02:10", "says": "Another first strike."}], "A. Made-up Editor")
    assert len(facts(record)) == 1


def test_a_fact_that_was_wrong_leaves_the_page_and_enters_the_corrections_log(record):
    from sbm_data import editorial

    opened(record)
    [fact_id] = editorial.add_topic_facts(record, "budget", [STRIKE], "A. Made-up Editor")
    for now_is, editor in (("", "B. Made-up Editor"), ("It was a drill.", "")):
        with pytest.raises(ValueError):
            editorial.withdraw_topic_fact(record, fact_id, now_is, editor)
    editorial.withdraw_topic_fact(record, fact_id, "It was a drill.", "B. Made-up Editor")
    assert facts(record) == []
    assert record.execute("SELECT entity_type, entity_id, was, now_is, created_by FROM correction").fetchall() == [
        ("topic", "budget", STRIKE["says"], "It was a drill.", "B. Made-up Editor")]
    with pytest.raises(ValueError):
        editorial.withdraw_topic_fact(record, fact_id, "It was a drill.", "B. Made-up Editor")
    editorial.add_topic_facts(record, "budget", [STRIKE], "A. Made-up Editor")
    assert len(facts(record)) == 1


def test_the_command_adds_a_file_of_facts_lists_them_and_withdraws_one(record, database_url, tmp_path):
    import json

    run = lambda *args: subprocess.run([sys.executable, "scripts/topics.py", *args], cwd=ROOT, capture_output=True, text=True,
                                       env={**os.environ, "SBM_DATABASE_URL": database_url, "SBM_EDITOR": "A. Made-up Editor"})
    opened(record)
    path = tmp_path / "facts.json"
    path.write_text(json.dumps([STRIKE, UNKNOWN]))
    added = run("facts", "budget", str(path))
    assert added.returncode == 0 and "added 2 facts" in added.stdout, added.stderr
    listed = run("list", "budget")
    assert STRIKE["says"] in listed.stdout and UNKNOWN["unknown"] in listed.stdout
    assert run("withdraw", "1", "--now", "It was a drill.").returncode == 0
    assert STRIKE["says"] not in run("list", "budget").stdout


def test_the_command_sets_the_words_a_topic_watches_for(record, database_url):
    opened(record)
    ran = subprocess.run([sys.executable, "scripts/topics.py", "watch", "budget", "budget", "stopgap"], cwd=ROOT, capture_output=True, text=True,
                         env={**os.environ, "SBM_DATABASE_URL": database_url, "SBM_EDITOR": "A. Made-up Editor"})
    assert ran.returncode == 0, ran.stderr
    assert record.execute("SELECT watch_words FROM topic WHERE id = 'budget'").fetchone() == (["budget", "stopgap"],)
