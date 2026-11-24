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


def test_votes_with_party_counts_only_votes_where_the_party_had_a_side(people):
    for pid, party in (("R1", "Republican"), ("R2", "Republican"), ("R3", "Republican"), ("D1", "Democrat"), ("I1", "Independent")):
        member(people, pid, party)
    vote(people, "v1", "2025-02-01", {"R1": "Yea", "R2": "Aye", "R3": "No", "D1": "Nay", "I1": "Yea"})   # Republicans: yea
    vote(people, "v2", "2025-02-02", {"R1": "Yea", "R2": "Nay", "R3": "Not Voting", "D1": "Yea"})         # Republicans split evenly
    vote(people, "v3", "2025-02-03", {"R1": "Nay", "R2": "Nay", "R3": "Present", "D1": "Yea"})            # Republicans: nay
    vote(people, "v4", "2024-02-03", {"R1": "Yea"})                                                       # before the term began

    rows = people.execute("SELECT person_id, votes_counted, with_party, percent FROM votes_with_party WHERE congress = 119 ORDER BY 1").fetchall()

    assert rows == [("D1", 3, 3, 100.0), ("R1", 2, 2, 100.0), ("R2", 2, 2, 100.0), ("R3", 1, 0, 0.0)]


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
