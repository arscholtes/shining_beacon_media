"""The prep sheet for an episode about one bill: the store's facts for each segment of the rundown, each with its source,
and blanks naming the documents the store does not hold (sbm_data/rundown.py)."""
import subprocess
import sys

import pytest

from conftest import ROOT, ROSTER, SOURCES

IN, OH = "ocd-division/country:us/state:in", "ocd-division/country:us/state:oh"
VOTE_URL = "https://clerk.house.gov/evs/2025/roll031.xml"


@pytest.fixture
def record(con):
    """One bill and one House passage vote, cast by three obviously made-up members."""
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO bill (id, body_id, session, identifier, title, summary) VALUES "
                "('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'The Example Act', 'This bill does an example thing.')")
    con.execute(f"""INSERT INTO jurisdiction (id, name, type, abbr, parent_id) VALUES
                    ('{IN}/cd:99', 'IN-99', 'congressional_district', 'IN', '{IN}'),
                    ('{OH}/cd:98', 'OH-98', 'congressional_district', 'OH', '{OH}') ON CONFLICT DO NOTHING""")
    for person, name, party, district in (("test-ada", "Ada Example", "Democrat", f"{IN}/cd:99"),
                                           ("test-bo", "Bo Sample", "Republican", f"{OH}/cd:98"),
                                           ("test-cy", "Cy Placeholder", "Republican", f"{IN}/cd:99")):
        con.execute("INSERT INTO person (id, name) VALUES (%s, %s)", (person, name))
        con.execute("""INSERT INTO term (person_id, body_id, office, jurisdiction_id, party, start_date)
                       VALUES (%s, 'us-house', 'Representative', %s, %s, '2025-01-03')""", (person, district, party))
    con.execute("""INSERT INTO vote_event (id, body_id, bill_id, date, question, result, yea, nay, not_voting, url)
                   VALUES ('us-119-1-h-31', 'us-house', 'us-119-hr-1', '2025-02-11', 'On Passage', 'Passed', 1, 1, 1, %s)""", (VOTE_URL,))
    con.execute("""INSERT INTO vote_position VALUES ('us-119-1-h-31', 'test-ada', 'Yea'), ('us-119-1-h-31', 'test-bo', 'Nay'),
                   ('us-119-1-h-31', 'test-cy', 'Not Voting')""")
    con.commit()
    return con


def sheet(con, bill="us-119-hr-1", **options):
    from sbm_data import rundown

    return rundown.sheet(con, bill, **options)


def test_the_sheet_follows_the_shows_rundown_in_order(record):
    page = sheet(record)
    places = [page.index(name) for name in ("The Question", "Bill Breakdown", "The Ledger", "For &amp; Against",
                                            "Where They Stand", "Your Call")]

    assert places == sorted(places)


def test_each_roll_call_on_the_bill_shows_the_sources_own_result_and_its_link(record):
    page = sheet(record)

    assert "On Passage" in page and "Passed" in page and VOTE_URL in page


def test_each_members_answer_is_shown_in_the_sources_words_including_not_voting(record):
    page = sheet(record)

    assert "Ada Example" in page and "Yea" in page and "Cy Placeholder" in page and "Not Voting" in page


def test_a_states_delegation_is_set_out_on_its_own_when_asked(record):
    page = sheet(record, state="IN")
    section = page[page.index("Indiana's members"):]

    assert "Ada Example" in section and "Cy Placeholder" in section and "Bo Sample" not in section.split("</section>")[0]


def test_a_bill_with_no_roll_call_says_so(record):
    record.execute("INSERT INTO bill (id, body_id, session, identifier, title) VALUES ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'Another Act')")
    record.commit()

    assert "No roll call on this bill yet" in sheet(record, "us-119-hr-2")


def test_the_bills_status_is_the_one_the_store_decides(record):
    record.execute("""INSERT INTO bill_action (bill_id, action_key, date, source_system, description, action_code)
                      VALUES ('us-119-hr-1', 'a1', '2025-02-11', 'Library of Congress', 'Passed/agreed to in House', '8000')""")
    record.commit()

    assert "Passed one chamber" in sheet(record)


def test_a_renamed_bill_is_asked_about_by_its_current_title_and_its_first_name_is_given_beside_it(record):
    record.execute("""UPDATE bill SET title = 'Example Continuing Appropriations Act, 2027', short_title = 'Example Roads Act'
                      WHERE id = 'us-119-hr-1'""")
    record.commit()
    page = sheet(record)
    question = page[page.index("The Question"):page.index("Bill Breakdown")]

    assert "pass H.R. 1, the Example Continuing Appropriations Act, 2027?" in question
    assert "Introduced as: Example Roads Act." in question


def test_a_bill_still_called_what_it_was_introduced_as_has_no_second_name(record):
    record.execute("UPDATE bill SET title = 'Example Roads Act', short_title = 'Example Roads Act' WHERE id = 'us-119-hr-1'")
    record.commit()
    page = sheet(record)
    question = page[page.index("The Question"):page.index("Bill Breakdown")]

    assert "pass H.R. 1, the Example Roads Act?" in question and "Introduced as" not in question


def test_a_bill_whose_two_titles_differ_only_in_punctuation_or_capitals_has_no_second_name(record):
    record.execute("UPDATE bill SET title = %s, short_title = %s WHERE id = 'us-119-hr-1'",
                   ("Example Veterans' Roads-Rail Act", "Example veterans’ Roads–Rail Act."))
    record.commit()
    page = sheet(record)
    question = page[page.index("The Question"):page.index("Bill Breakdown")]

    assert "pass H.R. 1, the Example Veterans" in question and "Introduced as" not in question


def test_what_the_store_does_not_hold_is_a_blank_naming_the_document_it_needs(record):
    page = sheet(record)
    ledger = page[page.index("The Ledger"):page.index("For &amp; Against")]

    assert "Congressional Budget Office" in ledger and "blank" in ledger


def test_text_from_the_record_is_shown_as_text_never_as_markup(record):
    record.execute("UPDATE bill SET title = '<script>alert(1)</script>' WHERE id = 'us-119-hr-1'")
    record.commit()
    page = sheet(record)

    assert "&lt;script&gt;" in page and "<script>alert(1)" not in page


def test_the_rundown_script_writes_the_sheet_to_a_file(record, database_url, tmp_path):
    out = tmp_path / "rundown.html"
    result = subprocess.run([sys.executable, "scripts/rundown.py", "us-119-hr-1", "--out", str(out)], cwd=ROOT,
                            env={"SBM_DATABASE_URL": database_url, "PATH": "/usr/bin:/bin"}, capture_output=True, text=True)

    assert result.returncode == 0, result.stderr
    assert "The Example Act" in out.read_text()
