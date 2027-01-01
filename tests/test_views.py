import pytest

from conftest import ROSTER, SOURCES


@pytest.fixture
def people(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    return con


def member(con, pid, party):
    con.execute("INSERT INTO person (id, name) VALUES (%s, %s)", (pid, pid))
    con.execute("INSERT INTO term (person_id, body_id, office, party, start_date, end_date) VALUES (%s, 'us-house', 'Representative', %s, '2025-01-03', '2027-01-03')",
                (pid, party))


def vote(con, vote_id, date, cast):
    con.execute("INSERT INTO vote_event (id, body_id, congress, session, date) VALUES (%s, 'us-house', 119, 1, %s)", (vote_id, date))
    for pid, option in cast.items():
        con.execute("INSERT INTO vote_position VALUES (%s, %s, %s)", (vote_id, pid, option))


def four_votes(con):
    for pid, party in (("R1", "Republican"), ("R2", "Republican"), ("R3", "Republican"), ("D1", "Democrat"), ("I1", "Independent")):
        member(con, pid, party)
    vote(con, "v1", "2025-02-01", {"R1": "Yea", "R2": "Aye", "R3": "No", "D1": "Nay", "I1": "Yea"})   # Republicans: yea
    vote(con, "v2", "2025-02-02", {"R1": "Yea", "R2": "Nay", "R3": "Not Voting", "D1": "Yea"})         # Republicans split evenly
    vote(con, "v3", "2025-02-03", {"R1": "Nay", "R2": "Nay", "R3": "Present", "D1": "Yea"})            # Republicans: nay
    vote(con, "v4", "2024-02-03", {"R1": "Yea"})                                                       # before the term began
    from sbm_data import db
    db.refresh_judgments(con, {"vote_position": 13})


def test_votes_with_party_counts_only_votes_where_the_party_had_a_side(people):
    four_votes(people)
    rows = people.execute("SELECT person_id, votes_counted, with_party, percent FROM votes_with_party WHERE congress = 119 ORDER BY 1").fetchall()

    assert rows == [("D1", 3, 3, 100.0), ("R1", 2, 2, 100.0), ("R2", 2, 2, 100.0), ("R3", 1, 0, 0.0)]


def test_party_line_vote_says_for_each_vote_whether_a_member_sided_with_their_party(people):
    four_votes(people)
    rows = people.execute("SELECT vote_event_id, person_id, side, party_side, with_party FROM party_line_vote ORDER BY 1, 2").fetchall()
    assert rows == [("v1", "D1", "nay", "nay", True), ("v1", "R1", "yea", "yea", True), ("v1", "R2", "yea", "yea", True),
                    ("v1", "R3", "nay", "yea", False),
                    ("v2", "D1", "yea", "yea", True),
                    ("v3", "D1", "yea", "yea", True), ("v3", "R1", "nay", "nay", True), ("v3", "R2", "nay", "nay", True)]


def test_a_new_vote_appears_in_party_line_vote_once_the_party_sides_are_refreshed(people):
    from sbm_data import db

    four_votes(people)
    vote(people, "v5", "2025-02-04", {"R1": "Nay", "R2": "Nay", "D1": "Yea"})
    in_view = lambda: people.execute("SELECT person_id, side, party_side FROM party_line_vote WHERE vote_event_id = 'v5' ORDER BY 1").fetchall()
    assert in_view() == []

    assert db.refresh_judgments(people, {"vote_position": 3}) == ["public_record.party_side"]
    assert in_view() == [("D1", "yea", "yea"), ("R1", "nay", "nay"), ("R2", "nay", "nay")]


def test_the_party_sides_are_refreshed_only_after_votes_or_terms_change(people):
    from sbm_data import db

    assert db.refresh_judgments(people, {}) == []
    assert db.refresh_judgments(people, {"bill": 5, "bill_action": 9}) == []
    assert db.refresh_judgments(people, {"term": 1}) == ["public_record.party_side"]
    assert db.refresh_judgments(people, {"vote_event": 1}) == ["public_record.party_side"]


def test_collect_says_which_stored_judgments_it_refreshed(database_url, tmp_path):
    import os, subprocess, sys

    from conftest import ROOT

    result = subprocess.run([sys.executable, "scripts/collect.py", "history", "--congress", "102", "--oldest", "101", "--minutes", "0",
                             "--record", str(tmp_path / "history.json")],
                            cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert "refreshed: []" in result.stdout


def test_vote_participation_counts_every_answer_but_not_voting(people):
    for pid in ("R1", "D1"):
        member(people, pid, "Republican" if pid == "R1" else "Democrat")
    vote(people, "v1", "2025-01-03", {"R1": "Jeffries", "D1": "Not Voting"})
    vote(people, "v2", "2025-02-01", {"R1": "Yea", "D1": "Not Voting"})
    vote(people, "v3", "2025-02-02", {"R1": "Present", "D1": "No"})
    vote(people, "v4", "2025-02-03", {"R1": "Not Voting", "D1": "Aye"})
    rows = people.execute("SELECT person_id, body_id, congress, roll_calls, answered, percent FROM vote_participation ORDER BY 1").fetchall()
    assert rows == [("D1", "us-house", 119, 4, 2, 50.0), ("R1", "us-house", 119, 4, 3, 75.0)]


def test_vote_participation_does_not_count_a_paired_or_announced_position_as_answering(people):
    member(people, "R1", "Republican")
    for n, option in enumerate(("Paired Yea", "Paired Nay", "Announced Yea", "Announced Nay", "Yea"), start=1):
        vote(people, f"v{n}", f"2025-02-0{n}", {"R1": option})
    rows = people.execute("SELECT person_id, roll_calls, answered FROM vote_participation").fetchall()
    assert rows == [("R1", 5, 1)]


IN_1 = "ocd-division/country:us/state:in/cd:1"


def person(con, pid):
    con.execute("INSERT INTO person (id, name) VALUES (%s, %s)", (pid, pid))


def term(con, pid, start, end, status="served", body="us-house", office="Representative", jurisdiction=None):
    con.execute("INSERT INTO term (person_id, body_id, office, jurisdiction_id, start_date, end_date, status) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                (pid, body, office, jurisdiction, start, end, status))


def service(con, pid, body="us-house"):
    return con.execute("SELECT serving_since, next_election, next_result FROM member_service WHERE person_id = %s AND body_id = %s",
                       (pid, body)).fetchone()


def test_member_service_dates_service_from_the_start_of_an_unbroken_run_in_the_chamber(people):
    person(people, "G1")
    term(people, "G1", "2015-01-03", "2017-01-03")
    term(people, "G1", "2017-01-03", "2019-01-03", body="us-senate", office="Senator")
    term(people, "G1", "2019-01-03", "2021-01-03")
    term(people, "G1", "2021-01-04", "2023-01-03")
    term(people, "G1", "2023-01-03", "2025-01-03")
    term(people, "G1", "2025-01-03", "2027-01-03", status="current")
    assert service(people, "G1")[0] == "2019-01-03"


def test_member_service_gives_the_year_of_the_next_election(people):
    assert service(people, "R000001")[1] == 2026
    assert service(people, "S000001", "us-senate")[1] == 2030


def test_member_service_says_a_member_who_won_the_next_term_was_reelected(people):
    assert service(people, "R000001") == ("2023-01-03", 2026, "reelected")


def test_member_service_says_a_member_is_leaving_when_someone_else_won_their_seat(people):
    assert service(people, "H000001")[2] == "leaving"


def test_member_service_says_a_race_is_uncalled_when_results_are_in_but_nobody_won_the_seat(people):
    from sbm_data.loaders import congress_legislators

    congress_legislators._cd(people, "IN", 1)
    person(people, "U1")
    term(people, "U1", "2025-01-03", "2027-01-03", status="current", jurisdiction=IN_1)
    assert service(people, "U1")[2] == "uncalled"


def test_member_service_says_nothing_of_a_result_before_any_are_in(people):
    assert service(people, "S000001", "us-senate")[2] is None


def test_member_service_says_nothing_of_the_result_for_an_office_the_roster_leaves_out(people):
    person(people, "DEL1")
    term(people, "DEL1", "2025-01-03", "2027-01-03", status="current", office="Delegate")
    assert service(people, "DEL1")[1:] == (2026, None)


@pytest.mark.parametrize("codes, step, name", [
    (["1000"], 1, "Introduced"),
    (["10000", "17000"], 2, "Passed one chamber"),
    (["1000", "8000", "17000"], 3, "Passed both chambers"),
    (["1000", "8000", "17000", "28000"], 4, "Sent to the President"),
    (["1000", "8000", "17000", "28000", "36000"], 5, "Became law"),
    (["1000", "8000", "17000", "28000", "31000"], 4, "Sent to the President"),
])
def test_bill_status_is_worked_out_from_action_codes(people, codes, step, name):
    people.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES ('b', 'us-house', '119', 'H.R. 9')")
    for i, code in enumerate(codes):
        people.execute("INSERT INTO bill_action (bill_id, action_key, action_code, source_system) VALUES ('b', %s, %s, 'Library of Congress')", (str(i), code))

    assert people.execute("SELECT step, step_name FROM bill_status WHERE bill_id = 'b'").fetchone() == (step, name)


def test_bill_keeps_no_second_copy_of_its_status(people):
    columns = {r[0] for r in people.execute("SELECT column_name FROM information_schema.columns WHERE table_name = 'bill'")}
    assert "status_step" not in columns


def roll_call(con, vote_id, question, bill_id=None, body="us-house"):
    con.execute("INSERT INTO vote_event (id, body_id, congress, session, date, question, bill_id) VALUES (%s, %s, 119, 2, '2026-12-17', %s, %s)",
                (vote_id, body, question, bill_id))


def bill(con, bill_id, title):
    con.execute("INSERT INTO bill (id, body_id, identifier, title) VALUES (%s, 'us-house', %s, %s)", (bill_id, bill_id.upper(), title))


OVERRIDES = (("h1", "Passage, Objections of the President To The Contrary Notwithstanding"),
             ("h2", "On Passage, Objections of the President to the Contrary Notwithstanding"),
             ("h3", "Passage, Objections of the President Not Withstanding"),
             ("s1", "On Overriding the Veto"))


def test_vote_event_kind_marks_a_veto_override_in_either_chamber_s_words(people):
    for vote_id, question in OVERRIDES + (("o1", "On the Objection"), ("p1", "On Passage"),
                                          ("m1", "On motion to postpone consideration of the veto message")):
        roll_call(people, vote_id, question)
    rows = people.execute("SELECT vote_event_id, override FROM vote_event_kind WHERE vote_event_id IN ('h1', 'h2', 'h3', 's1', 'o1', 'p1', 'm1') ORDER BY 1").fetchall()
    assert rows == [("h1", True), ("h2", True), ("h3", True), ("m1", False), ("o1", False), ("p1", False), ("s1", True)]


def test_vote_event_kind_keeps_the_kind_it_gave_an_override_before(people):
    for vote_id, question in OVERRIDES + (("p1", "On Passage"),):
        roll_call(people, vote_id, question)
    rows = people.execute("SELECT vote_event_id, kind FROM vote_event_kind WHERE vote_event_id IN ('h1', 's1', 'p1') ORDER BY 1").fetchall()
    assert rows == [("h1", "other"), ("p1", "passage"), ("s1", "other")]


def importance_record(con):
    bill(con, "us-119-hr-1", "A made-up bill")
    bill(con, "us-119-hres-2", "Impeaching a made-up officer, for high crimes and misdemeanors.")
    bill(con, "us-119-hr-3", "A made-up bill the President signed")
    con.execute("""INSERT INTO bill_action (bill_id, date, description, action_code, source_system) VALUES
                   ('us-119-hr-3', '2026-12-30', 'Signed by President.', '36000', 'Library of Congress'),
                   ('us-119-hr-1', '2026-12-17', 'Passed House', '8000', 'Library of Congress')""")
    for vote_id, question, bill_id, body in (
            ("override", "Passage, Objections of the President To The Contrary Notwithstanding", "us-119-hr-1", "us-house"),
            ("conviction", "Guilty or Not Guilty", None, "us-senate"),
            ("impeachment", "On Agreeing to the Resolution", "us-119-hres-2", "us-house"),
            ("table-impeachment", "On Motion to Table", "us-119-hres-2", "us-house"),
            ("passage", "On Passage", "us-119-hr-1", "us-house"),
            ("nomination", "On the Nomination", None, "us-senate"),
            ("treaty", "On the Resolution of Ratification", None, "us-senate"),
            ("cloture", "On the Cloture Motion", "us-119-hr-1", "us-senate"),
            ("amendment", "On Agreeing to the Amendment", "us-119-hr-1", "us-house")):
        roll_call(con, vote_id, question, bill_id, body)


def article_about(con, media_id, vote_id):
    con.execute("INSERT INTO editorial.media_item (id, kind, title, published) VALUES (%s, 'article', 'A made-up headline', '2026-12-18')", (media_id,))
    con.execute("""INSERT INTO editorial.article (media_id, writer, vote_event_id, body, draft, sheet) VALUES (%s, 'wells', %s, 'Made-up.', '{}', '{}')""",
                (media_id, vote_id))


def test_importance_puts_each_roll_call_on_its_step_from_one_to_four(people):
    importance_record(people)
    rows = dict(people.execute("SELECT entity_id, step FROM editorial.importance WHERE entity_type = 'vote_event'").fetchall())
    assert {k: rows[k] for k in ("override", "conviction", "impeachment", "passage", "nomination", "treaty", "cloture", "amendment", "table-impeachment")} == {
        "override": 4, "conviction": 4, "impeachment": 4, "passage": 3, "nomination": 2, "treaty": 2,
        "cloture": 1, "amendment": 1, "table-impeachment": 1}


def test_importance_puts_a_bill_on_step_four_once_it_became_law_and_lists_no_other_bill(people):
    importance_record(people)
    rows = people.execute("SELECT entity_id, step FROM editorial.importance WHERE entity_type = 'bill' AND entity_id LIKE 'us-119-%' ORDER BY 1").fetchall()
    assert rows == [("us-119-hr-3", 4)]


def test_importance_gives_an_article_the_step_of_the_roll_call_it_was_written_from(people):
    importance_record(people)
    article_about(people, "override-wells", "override")
    article_about(people, "cloture-wells", "cloture")
    rows = people.execute("SELECT entity_id, step FROM editorial.importance WHERE entity_type = 'article' ORDER BY 1").fetchall()
    assert rows == [("cloture-wells", 1), ("override-wells", 4)]
