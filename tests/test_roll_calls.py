import os
import shutil
import time
import urllib.error
from datetime import date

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

    return roll_calls.load(con, tmp_path / "archive", 119, 1, house_url=site[1], senate_url=site[1], delay=0, senate_delay=0)


def test_a_house_vote_is_loaded_with_the_sources_own_result(people, site, tmp_path):
    assert load(people, site, tmp_path) == {"house": 2, "senate": 1, "senate_waiting": [], "refused": {}}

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

    assert load(people, site, tmp_path) == {"house": 2, "senate": 1, "senate_waiting": [], "refused": {}}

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


def listed(con, vote_id):
    return con.execute("SELECT scheme, value, name, party, state, option FROM vote_listed_voter WHERE vote_event_id = %s ORDER BY value",
                       (vote_id,)).fetchall()


def stated(con, vote_id):
    return con.execute("SELECT stated_totals FROM vote_event WHERE id = %s", (vote_id,)).fetchone()[0]


def test_a_voter_we_hold_no_person_for_is_kept_as_the_file_lists_them(people, site, tmp_path):
    path = site[0] / "evs/2025/roll001.xml"
    path.write_text(path.read_text().replace('name-id="H000001"', 'name-id="Z999999"'))
    assert 'name-id="Z999999"' in path.read_text()

    load(people, site, tmp_path)

    assert listed(people, "us-119-1-h-1") == [("bioguide", "Z999999", "Housemember", "R", "IN", "Yea")]
    assert people.execute("SELECT person_id, option FROM vote_position WHERE vote_event_id = 'us-119-1-h-1'").fetchall() == [("R000001", "Nay")]
    assert people.execute("SELECT yea, nay FROM vote_event WHERE id = 'us-119-1-h-1'").fetchone() == (1, 1)
    assert stated(people, "us-119-1-h-1") is None


def test_totals_that_disagree_with_the_member_rows_are_kept_beside_them(people, site, tmp_path):
    path = site[0] / "legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml"
    path.write_text(path.read_text().replace("<yeas>1</yeas>", "<yeas>2</yeas>"))
    assert "<yeas>2</yeas>" in path.read_text()

    load(people, site, tmp_path)

    assert people.execute("SELECT yea, nay FROM vote_event WHERE id = 'us-119-1-s-1'").fetchone() == (1, 0)
    assert stated(people, "us-119-1-s-1") == {"yea": 2, "nay": 0, "present": 0, "not_voting": 0}


def test_an_elections_candidate_totals_that_disagree_are_kept_beside_the_rows(people, site, tmp_path):
    path = site[0] / "evs/2025/roll002.xml"
    text = path.read_text()
    path.write_text(text.replace("<candidate>Jeffries</candidate><candidate-total>1<", "<candidate>Jeffries</candidate><candidate-total>2<"))
    assert path.read_text() != text

    load(people, site, tmp_path)

    assert stated(people, "us-119-1-h-2") == {"Johnson (LA)": 1, "Jeffries": 2}
    assert people.execute("SELECT count(*) FROM vote_position WHERE vote_event_id = 'us-119-1-h-2'").fetchone()[0] == 2


def test_a_vote_the_senate_says_has_no_data_is_kept_with_its_note_and_no_members(people, site, tmp_path):
    from sbm_data.loaders import roll_calls

    assert roll_calls.load(people, tmp_path / "archive", 116, 2, senate_url=site[1], senate_delay=0, chambers=("senate",)) == {"house": 0, "senate": 1, "senate_waiting": [], "refused": {}}

    assert people.execute("""SELECT date, question, motion, result, yea, nay, present, not_voting, source_note
                             FROM vote_event WHERE id = 'us-116-2-s-216'""").fetchone() == (
        "2020-10-23", "On the Motion", "Motion to Open the Doors", "Motion Agreed to", None, None, None, None,
        "Vote data is unavailable due to secret session.")
    assert people.execute("SELECT count(*) FROM vote_position WHERE vote_event_id = 'us-116-2-s-216'").fetchone()[0] == 0
    assert listed(people, "us-116-2-s-216") == []


def test_a_run_that_stops_part_way_keeps_the_votes_it_finished(people, site, tmp_path):
    import xml.etree.ElementTree as ET

    path = site[0] / "evs/2025/roll002.xml"
    path.write_text(path.read_text()[:300])

    with pytest.raises(ET.ParseError):
        load(people, site, tmp_path)
    people.rollback()

    assert [r[0] for r in people.execute("SELECT id FROM vote_event")] == ["us-119-1-h-1"]


@pytest.fixture
def past_999(people):
    """Roll call 999 of 2007 stored, as the Clerk's XML files leave it, and the bill the next vote is on."""
    people.execute("INSERT INTO vote_event (id, body_id, congress, session, roll_number) VALUES ('us-110-1-h-999', 'us-house', 110, 1, 999)")
    people.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES ('us-110-hr-1', 'us-house', '110', 'H.R. 1')")
    people.commit()
    return people


def load_2007(con, site, tmp_path):
    from sbm_data.loaders import roll_calls

    return roll_calls.load(con, tmp_path / "archive", 110, 1, house_url=site[1], senate_url=site[1], delay=0, chambers=("house",))


def test_a_house_vote_past_999_is_read_from_the_clerks_vote_page(past_999, site, tmp_path):
    assert load_2007(past_999, site, tmp_path)["house"] == 3

    event = past_999.execute("""SELECT body_id, bill_id, congress, session, roll_number, date, time, question, motion, vote_type,
                                       result, yea, nay, present, not_voting, url FROM vote_event WHERE id = 'us-110-1-h-1000'""").fetchone()
    assert event == ("us-house", "us-110-hr-1", 110, 1, 1000, "2007-10-24", "15:04", "On Passage", "Example Roads Act",
                     "YEA-AND-NAY", "Passed", 1, 1, 0, 0, f"{site[1]}/Votes/20071000")


def test_a_vote_page_finds_members_by_either_link_to_their_bioguide_id(past_999, site, tmp_path):
    load_2007(past_999, site, tmp_path)

    positions = past_999.execute("SELECT person_id, option FROM vote_position WHERE vote_event_id = 'us-110-1-h-1000' ORDER BY 1").fetchall()
    assert positions == [("H000001", "Yea"), ("R000001", "Nay")]


def test_a_vote_page_counts_ayes_and_noes_as_yeas_and_nays(past_999, site, tmp_path):
    load_2007(past_999, site, tmp_path)

    assert past_999.execute("SELECT vote_type, yea, nay FROM vote_event WHERE id = 'us-110-1-h-1001'").fetchone() == ("RECORDED VOTE", 1, 1)
    positions = past_999.execute("SELECT person_id, option FROM vote_position WHERE vote_event_id = 'us-110-1-h-1001' ORDER BY 1").fetchall()
    assert positions == [("H000001", "Aye"), ("R000001", "No")]


def test_a_vote_page_member_we_hold_no_person_for_is_kept_as_the_page_lists_them(past_999, site, tmp_path):
    path = site[0] / "Votes/20071000"
    path.write_text(path.read_text().replace("index=H000001", "index=Z999999"))
    assert "index=Z999999" in path.read_text()

    load_2007(past_999, site, tmp_path)

    assert listed(past_999, "us-110-1-h-1000") == [("bioguide", "Z999999", "Housemember", "Republican", "IN", "Yea")]


def test_a_vote_page_whose_totals_disagree_with_its_rows_is_kept_with_both(past_999, site, tmp_path):
    path = site[0] / "Votes/20071000"
    path.write_text(path.read_text().replace('aria-label="yea, 1"', 'aria-label="yea, 2"').replace("<label>yea:</label> 1", "<label>yea:</label> 2"))
    assert 'aria-label="yea, 2"' in path.read_text() and "<label>yea:</label> 2" in path.read_text()

    load_2007(past_999, site, tmp_path)

    assert stated(past_999, "us-110-1-h-1000") == {"yea": 2, "nay": 1, "present": 0, "not_voting": 0}


def test_a_second_run_past_999_asks_only_for_what_could_be_new(past_999, site, tmp_path):
    from sbm_data import db

    load_2007(past_999, site, tmp_path)
    past_999.commit()
    before = past_999.execute("SELECT max(id) FROM fetch_log").fetchone()[0]
    db.changed.clear()

    assert load_2007(past_999, site, tmp_path)["house"] == 3

    asked = [r[0].rsplit("/", 1)[1] for r in past_999.execute("SELECT url FROM fetch_log WHERE id > %s ORDER BY id", (before,))]
    assert asked == ["roll1002.xml", "20071002"]
    assert dict(db.changed) == {}


def test_the_senate_gets_five_seconds_between_requests_and_the_house_one(people, site, tmp_path, monkeypatch):
    from sbm_data.loaders import roll_calls

    pauses = []
    monkeypatch.setattr(roll_calls.time, "sleep", pauses.append)
    roll_calls.load(people, tmp_path / "archive", 119, 1, house_url=site[1], senate_url=site[1])

    assert pauses == [1.0, 1.0, 5.0]


SENATE_1191 = "legislative/LIS/roll_call_votes/vote1191"


def senate_lists(site, *numbers):
    """List these vote numbers on the session's menu beside vote 1, as the Senate's menu lists a vote."""
    menu = site[0] / "legislative/LIS/roll_call_lists/vote_menu_119_1.xml"
    text = menu.read_text()
    entry = text[text.index("<vote>"):text.index("</vote>") + len("</vote>")]
    added = "".join(entry.replace("<vote_number>00001<", f"<vote_number>{n:05d}<") for n in numbers)
    menu.write_text(text.replace("</votes>", added + "</votes>"))


def senate_publishes(site, number):
    """Publish vote 1's file as vote `number`, with a later modified time so the server sends it rather than "not modified"."""
    folder = site[0] / SENATE_1191
    target = folder / f"vote_119_1_{number:05d}.xml"
    target.write_text((folder / "vote_119_1_00001.xml").read_text().replace("<vote_number>1<", f"<vote_number>{number}<"))
    later = time.time() + 5
    os.utime(target, (later, later))


def senate_has_not_published(site, number):
    """Serve, where vote `number`'s file will be, the page senate.gov's redirect leads to for a vote it has not published yet."""
    shutil.copy(VOTES / "roll-call-vote-not-available.html", site[0] / SENATE_1191 / f"vote_119_1_{number:05d}.xml")


def test_a_senate_vote_listed_but_not_yet_published_is_skipped_and_named_as_waiting(people, site, tmp_path):
    senate_lists(site, 2, 3)
    senate_has_not_published(site, 2)
    senate_publishes(site, 3)

    assert load(people, site, tmp_path) == {"house": 2, "senate": 2, "senate_waiting": [2], "refused": {}}
    assert people.execute("SELECT roll_number FROM vote_event WHERE body_id = 'us-senate' ORDER BY 1").fetchall() == [(1,), (3,)]


def test_a_waiting_senate_vote_loads_once_the_senate_publishes_it(people, site, tmp_path):
    senate_lists(site, 2)
    senate_has_not_published(site, 2)
    load(people, site, tmp_path)
    people.commit()

    senate_publishes(site, 2)

    assert load(people, site, tmp_path) == {"house": 2, "senate": 2, "senate_waiting": [], "refused": {}}


def test_a_senate_vote_still_unpublished_a_day_after_we_first_asked_stops_the_run_naming_it(people, site, tmp_path):
    senate_lists(site, 2)
    senate_has_not_published(site, 2)
    load(people, site, tmp_path)
    people.execute("UPDATE fetch_log SET requested_at = requested_at - interval '25 hours' WHERE url LIKE '%%vote_119_1_00002.xml'")
    people.commit()

    with pytest.raises(ValueError, match="vote 2 "):
        load(people, site, tmp_path)


def test_a_senate_answer_that_is_neither_a_vote_nor_its_unavailable_page_stops_the_run_naming_it(people, site, tmp_path):
    senate_lists(site, 2)
    shutil.copy(VOTES / "senate-moved-permanently.html", site[0] / SENATE_1191 / "vote_119_1_00002.xml")

    with pytest.raises(ValueError, match="vote_119_1_00002.xml"):
        load(people, site, tmp_path)


def host(site):
    return site[1].removeprefix("http://")


MENU = "/legislative/LIS/roll_call_lists/vote_menu_119_1.xml"


def test_a_senate_vote_the_senate_refuses_ends_its_part_with_the_votes_stored_and_a_refused_line(people, site, refuse, tmp_path):
    senate_lists(site, 2, 3)
    senate_publishes(site, 3)
    refuse[f"/{SENATE_1191}/vote_119_1_00002.xml"] = 403

    result = load(people, site, tmp_path)

    assert result["senate"] == 1 and result["refused"] == {"senate": f"refused by {host(site)} (403 Forbidden)"}


def test_a_senate_vote_that_gets_no_answer_ends_its_part_the_same_way(people, site, refuse, tmp_path):
    senate_lists(site, 2)
    refuse[f"/{SENATE_1191}/vote_119_1_00002.xml"] = None

    result = load(people, site, tmp_path)

    assert result["senate"] == 1 and result["refused"] == {"senate": f"no answer from {host(site)}"}


def test_a_house_the_clerk_refuses_still_lets_the_senate_load(people, site, refuse, tmp_path):
    refuse["/evs/2025/roll001.xml"] = 429

    assert load(people, site, tmp_path) == {"house": 0, "senate": 1, "senate_waiting": [],
                                            "refused": {"house": f"refused by {host(site)} (429 Too Many Requests)"}}


def test_a_server_error_still_stops_the_run(people, site, refuse, tmp_path):
    refuse["/evs/2025/roll001.xml"] = 500

    with pytest.raises(urllib.error.HTTPError, match="500"):
        load(people, site, tmp_path)


def page_asked(con, path):
    """Returns how many times a run asked for a vote's page on the Clerk's site."""
    return con.execute("SELECT count(*) FROM fetch_log WHERE url LIKE %s", (f"%{path}",)).fetchone()[0]


def test_a_vote_file_the_clerk_answers_500_ends_the_house_list_when_its_page_says_not_found(people, site, refuse, tmp_path):
    refuse["/evs/2025/roll003.xml"] = 500
    shutil.copy(VOTES / "Votes/20071002", site[0] / "Votes/20253")

    assert load(people, site, tmp_path) == {"house": 2, "senate": 1, "senate_waiting": [], "refused": {}}
    assert page_asked(people, "/Votes/20253") == 1


def test_a_500_on_a_vote_whose_page_shows_it_still_stops_the_run(people, site, refuse, tmp_path):
    refuse["/evs/2025/roll003.xml"] = 500
    shutil.copy(VOTES / "Votes/20071000", site[0] / "Votes/20253")

    with pytest.raises(urllib.error.HTTPError, match="500"):
        load(people, site, tmp_path)
    assert page_asked(people, "/Votes/20253") == 1


def test_a_500_on_a_vote_whose_page_is_neither_a_vote_nor_not_found_still_stops_the_run(people, site, refuse, tmp_path):
    refuse["/evs/2025/roll003.xml"] = 500
    page = (VOTES / "Votes/20071000").read_text()
    held = page[:page.index('<tbody id="member-votes"')]
    assert "Roll Call 1000" in held and "member-votes" not in held and "Roll Call Vote not found." not in held
    (site[0] / "Votes/20253").write_text(held)

    with pytest.raises(urllib.error.HTTPError, match="500"):
        load(people, site, tmp_path)
    assert page_asked(people, "/Votes/20253") == 1


def page_answers(con, path):
    """Returns the status the Clerk's site gave each time a run asked for a vote's page, in order."""
    return [r[0] for r in con.execute("SELECT status FROM fetch_log WHERE url LIKE %s ORDER BY id", (f"%{path}",))]


@pytest.fixture
def pauses(monkeypatch):
    """The loader's waits, recorded instead of waited out."""
    from sbm_data.loaders import roll_calls

    waited = []
    monkeypatch.setattr(roll_calls.time, "sleep", waited.append)
    return waited


def test_a_vote_page_the_clerk_refuses_once_is_asked_again_and_ends_the_house_list(people, site, refuse, tmp_path, pauses):
    refuse["/evs/2025/roll003.xml"] = 500
    shutil.copy(VOTES / "Votes/20071002", site[0] / "Votes/20253")
    refuse["/Votes/20253"] = [400]

    assert load(people, site, tmp_path) == {"house": 2, "senate": 1, "senate_waiting": [], "refused": {}}
    assert page_answers(people, "/Votes/20253") == [400, 200]
    assert pauses[:3] == [0, 0, 5.0]


def test_a_vote_page_the_clerk_refuses_twice_still_stops_the_run(people, site, refuse, tmp_path, pauses):
    refuse["/evs/2025/roll003.xml"] = 500
    shutil.copy(VOTES / "Votes/20071002", site[0] / "Votes/20253")
    refuse["/Votes/20253"] = [400, 400]

    with pytest.raises(urllib.error.HTTPError, match="500"):
        load(people, site, tmp_path)
    assert page_answers(people, "/Votes/20253") == [400, 400]


def test_a_vote_past_999_whose_page_is_refused_once_is_read_on_the_second_ask(past_999, site, refuse, tmp_path, pauses):
    refuse["/Votes/20071000"] = [400]

    assert load_2007(past_999, site, tmp_path)["house"] == 3
    assert page_answers(past_999, "/Votes/20071000") == [400, 200]


def test_a_source_refusing_everything_for_longer_than_three_hours_stops_the_run_naming_it_and_how_long(people, site, refuse, tmp_path):
    refuse[MENU] = 403
    load(people, site, tmp_path)
    people.execute("UPDATE fetch_log SET requested_at = requested_at - interval '4 hours'")
    people.commit()

    with pytest.raises(RuntimeError, match=r"senate-votes .* 4 h"):
        load(people, site, tmp_path)


def test_a_refusal_after_days_with_no_request_is_not_counted_as_days_quiet(people, site, refuse, tmp_path):
    load(people, site, tmp_path)
    people.execute("UPDATE fetch_log SET requested_at = requested_at - interval '2 days'")
    people.commit()
    refuse[MENU] = 403

    assert load(people, site, tmp_path)["refused"] == {"senate": f"refused by {host(site)} (403 Forbidden)"}


def test_the_sitting_congress_and_session_turn_over_on_january_3():
    from datetime import date

    from sbm_data.loaders import roll_calls

    assert roll_calls.sitting(date(2025, 2, 11)) == (119, 1)
    assert roll_calls.sitting(date(2026, 1, 2)) == (119, 1)
    assert roll_calls.sitting(date(2026, 12, 30)) == (119, 2)
    assert roll_calls.sitting(date(2027, 1, 3)) == (120, 1)


def test_a_house_vote_on_a_bill_not_yet_stored_is_linked_once_the_bill_is_stored(people, site, tmp_path):
    people.execute("DELETE FROM bill WHERE id = 'us-119-hr-1'")
    people.commit()
    load(people, site, tmp_path)
    assert people.execute("SELECT bill_id, named_bill FROM vote_event WHERE id = 'us-119-1-h-1'").fetchone() == (None, "us-119-hr-1")

    people.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES ('us-119-hr-1', 'us-house', '119', 'H.R. 1')")
    people.commit()
    load(people, site, tmp_path)

    assert people.execute("SELECT bill_id FROM vote_event WHERE id = 'us-119-1-h-1'").fetchone()[0] == "us-119-hr-1"


def test_a_senate_vote_on_a_bill_not_yet_stored_is_linked_once_the_bill_is_stored(people, site, tmp_path):
    people.execute("DELETE FROM bill WHERE id = 'us-119-s-1'")
    people.commit()
    load(people, site, tmp_path)
    assert people.execute("SELECT bill_id, named_bill FROM vote_event WHERE id = 'us-119-1-s-1'").fetchone() == (None, "us-119-s-1")

    people.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES ('us-119-s-1', 'us-senate', '119', 'S. 1')")
    people.commit()
    load(people, site, tmp_path)

    assert people.execute("SELECT bill_id FROM vote_event WHERE id = 'us-119-1-s-1'").fetchone()[0] == "us-119-s-1"


def test_a_vote_on_no_bill_names_none(people, site, tmp_path):
    load(people, site, tmp_path)

    assert people.execute("SELECT bill_id, named_bill FROM vote_event WHERE id = 'us-119-1-h-2'").fetchone() == (None, None)


def test_a_run_after_a_late_link_writes_nothing(people, site, tmp_path):
    from sbm_data import db

    people.execute("DELETE FROM bill WHERE id = 'us-119-s-1'")
    people.commit()
    load(people, site, tmp_path)
    people.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES ('us-119-s-1', 'us-senate', '119', 'S. 1')")
    people.commit()
    load(people, site, tmp_path)
    people.commit()
    assert people.execute("SELECT bill_id FROM vote_event WHERE id = 'us-119-1-s-1'").fetchone()[0] == "us-119-s-1"
    db.changed.clear()

    load(people, site, tmp_path)

    assert dict(db.changed) == {}


def unname(con):
    """Leaves every stored vote as a vote stored before the bill it names was kept: no name, no link."""
    con.execute("UPDATE vote_event SET bill_id = NULL, named_bill = NULL")
    con.commit()
    assert con.execute("SELECT count(*) FROM vote_event WHERE bill_id IS NOT NULL OR named_bill IS NOT NULL").fetchone()[0] == 0


def test_the_bill_a_stored_vote_names_is_read_from_its_saved_file_and_linked(people, site, tmp_path):
    from sbm_data.loaders import roll_calls

    load(people, site, tmp_path)
    unname(people)

    assert roll_calls.name_bills(people, tmp_path / "archive") == {"named": 2, "no_copy": 0}
    assert people.execute("SELECT id, bill_id, named_bill FROM vote_event ORDER BY id").fetchall() == [
        ("us-119-1-h-1", "us-119-hr-1", "us-119-hr-1"), ("us-119-1-h-2", None, None), ("us-119-1-s-1", "us-119-s-1", "us-119-s-1")]


def test_a_stored_vote_with_no_saved_file_is_counted_and_left_as_it_was(people, site, tmp_path):
    from pathlib import Path

    from sbm_data.loaders import roll_calls

    load(people, site, tmp_path)
    unname(people)
    saved = people.execute("SELECT archive_path FROM fetch_log WHERE url LIKE '%%/roll001.xml' AND archive_path IS NOT NULL").fetchone()[0]
    Path(saved).unlink()
    assert not Path(saved).exists()

    assert roll_calls.name_bills(people, tmp_path / "archive") == {"named": 1, "no_copy": 1}
    assert people.execute("SELECT bill_id, named_bill FROM vote_event WHERE id = 'us-119-1-h-1'").fetchone() == (None, None)


SENATE_LISTS = "legislative/LIS/roll_call_lists"
NEW_MENU = f"/{SENATE_LISTS}/vote_menu_120_1.xml"
LAST_MENU = f"/{SENATE_LISTS}/vote_menu_119_2.xml"


def load_120(con, site, tmp_path, chambers=("senate",), today=date(2027, 1, 4)):
    """Loads the 120th Congress's first session, the day after it convenes unless `today` says otherwise."""
    from sbm_data.loaders import roll_calls

    return roll_calls.load(con, tmp_path / "archive", 120, 1, house_url=site[1], senate_url=site[1], delay=0, senate_delay=0,
                           chambers=chambers, today=today)


def last_session_served_at(site, name):
    """Serves the fixture session's list under another session's name, as senate.gov answered for the 120th on Jan. 2, 2027."""
    shutil.copy(site[0] / SENATE_LISTS / "vote_menu_119_1.xml", site[0] / SENATE_LISTS / name)
    # HTTP dates count whole seconds, so a list replaced in the second it was first served would be answered "unchanged".
    later = time.time() + 5
    os.utime(site[0] / SENATE_LISTS / name, (later, later))


def test_a_senate_list_for_another_session_asks_for_no_vote_file(people, site, tmp_path):
    last_session_served_at(site, "vote_menu_120_1.xml")

    result = load_120(people, site, tmp_path)

    assert (result["senate"], result["senate_waiting"], result["refused"]) == (0, [], {})
    assert "119th Congress, session 1" in result["no_senate_list"]
    asked = [r[0].rsplit("/", 1)[1] for r in people.execute("SELECT url FROM fetch_log ORDER BY id")]
    assert asked == ["vote_menu_120_1.xml"]


def test_a_house_vote_file_for_another_session_is_refused_and_not_stored(people, site, tmp_path):
    (site[0] / "evs/2027").mkdir()
    shutil.copy(VOTES / "evs/2025/roll001.xml", site[0] / "evs/2027/roll001.xml")

    with pytest.raises(ValueError, match="roll001.xml"):
        load_120(people, site, tmp_path, chambers=("house",))
    assert people.execute("SELECT count(*) FROM vote_event WHERE congress = 120").fetchone()[0] == 0


def test_a_senate_vote_file_for_another_session_is_refused_and_not_stored(people, site, tmp_path):
    menu = (site[0] / SENATE_LISTS / "vote_menu_119_1.xml").read_text()
    (site[0] / SENATE_LISTS / "vote_menu_120_1.xml").write_text(menu.replace("<congress>119<", "<congress>120<"))
    (site[0] / "legislative/LIS/roll_call_votes/vote1201").mkdir()
    shutil.copy(site[0] / SENATE_1191 / "vote_119_1_00001.xml", site[0] / "legislative/LIS/roll_call_votes/vote1201/vote_120_1_00001.xml")

    with pytest.raises(ValueError, match="vote_120_1_00001.xml"):
        load_120(people, site, tmp_path)
    assert people.execute("SELECT count(*) FROM vote_event WHERE congress = 120").fetchone()[0] == 0


def test_a_new_sessions_list_the_senate_refuses_is_not_published_yet_when_the_last_sessions_list_answers(people, site, refuse, tmp_path):
    last_session_served_at(site, "vote_menu_119_2.xml")
    refuse[NEW_MENU] = 403

    result = load_120(people, site, tmp_path)

    assert result["refused"] == {}
    assert "120th Congress, session 1" in result["no_senate_list"]


def test_a_new_sessions_list_refused_with_the_last_sessions_is_a_refusal(people, site, refuse, tmp_path):
    refuse[NEW_MENU] = 403
    refuse[LAST_MENU] = 403

    result = load_120(people, site, tmp_path)

    assert result["refused"] == {"senate": f"refused by {host(site)} (403 Forbidden)"} and "no_senate_list" not in result


def test_a_new_sessions_list_refused_a_month_after_it_opened_is_a_refusal(people, site, refuse, tmp_path):
    last_session_served_at(site, "vote_menu_119_2.xml")
    refuse[NEW_MENU] = 403

    result = load_120(people, site, tmp_path, today=date(2027, 2, 3))

    assert result["refused"] == {"senate": f"refused by {host(site)} (403 Forbidden)"}
    assert not people.execute("SELECT 1 FROM fetch_log WHERE url LIKE %s", (f"%{LAST_MENU}",)).fetchone()


def test_a_session_is_new_from_the_january_3_it_opens_for_30_days():
    from sbm_data.loaders import roll_calls

    assert roll_calls.opened(120, 1) == date(2027, 1, 3)
    assert [roll_calls.new_session(120, 1, day) for day in (date(2027, 1, 2), date(2027, 1, 3), date(2027, 2, 1), date(2027, 2, 2))] == [
        False, True, True, False]


def a_senate_vote_of_the_new_session_stored(con, site, tmp_path):
    """Serves and loads vote 1 of the 120th Congress's first session: the fixture vote and list, naming that session."""
    lists, votes = site[0] / SENATE_LISTS, site[0] / "legislative/LIS/roll_call_votes/vote1201"
    (lists / "vote_menu_120_1.xml").write_text((lists / "vote_menu_119_1.xml").read_text().replace("<congress>119<", "<congress>120<"))
    votes.mkdir()
    (votes / "vote_120_1_00001.xml").write_text((site[0] / SENATE_1191 / "vote_119_1_00001.xml").read_text().replace("<congress>119<", "<congress>120<"))
    load_120(con, site, tmp_path)
    assert con.execute("SELECT id FROM vote_event WHERE congress = 120").fetchall() == [("us-120-1-s-1",)]


def test_a_senate_list_for_another_session_fails_once_we_hold_a_vote_of_the_session(people, site, tmp_path):
    a_senate_vote_of_the_new_session_stored(people, site, tmp_path)
    last_session_served_at(site, "vote_menu_120_1.xml")

    with pytest.raises(ValueError, match="119th Congress, session 1"):
        load_120(people, site, tmp_path)
    assert [r[0] for r in people.execute("SELECT status FROM fetch_log WHERE url LIKE %s ORDER BY id", (f"%{NEW_MENU}",))] == [200, 200]


def test_a_senate_list_for_another_session_fails_a_month_after_the_session_opened(people, site, tmp_path):
    last_session_served_at(site, "vote_menu_120_1.xml")

    with pytest.raises(ValueError, match="119th Congress, session 1"):
        load_120(people, site, tmp_path, today=date(2027, 2, 2))


def test_a_new_sessions_list_refused_once_we_hold_a_vote_of_it_is_a_refusal(people, site, refuse, tmp_path):
    a_senate_vote_of_the_new_session_stored(people, site, tmp_path)
    last_session_served_at(site, "vote_menu_119_2.xml")
    refuse[NEW_MENU] = 403

    result = load_120(people, site, tmp_path)

    assert result["refused"] == {"senate": f"refused by {host(site)} (403 Forbidden)"} and "no_senate_list" not in result
    assert not people.execute("SELECT 1 FROM fetch_log WHERE url LIKE %s", (f"%{LAST_MENU}",)).fetchone()


def load_119_2(con, site, tmp_path, chambers):
    """Loads the 119th Congress's second session two days after it opened."""
    from sbm_data.loaders import roll_calls

    return roll_calls.load(con, tmp_path / "archive", 119, 2, house_url=site[1], senate_url=site[1], delay=0, senate_delay=0,
                           chambers=chambers, today=date(2026, 1, 5))


def test_a_house_vote_file_of_the_congresss_other_session_is_refused_and_not_stored(people, site, tmp_path):
    (site[0] / "evs/2026").mkdir()
    shutil.copy(VOTES / "evs/2025/roll001.xml", site[0] / "evs/2026/roll001.xml")

    with pytest.raises(ValueError, match="roll001.xml"):
        load_119_2(people, site, tmp_path, ("house",))
    assert people.execute("SELECT count(*) FROM vote_event WHERE session = 2").fetchone()[0] == 0


def test_a_senate_list_of_the_congresss_other_session_asks_for_no_vote_file(people, site, tmp_path):
    last_session_served_at(site, "vote_menu_119_2.xml")

    result = load_119_2(people, site, tmp_path, ("senate",))

    assert "119th Congress, session 1" in result["no_senate_list"]
    assert [r[0].rsplit("/", 1)[1] for r in people.execute("SELECT url FROM fetch_log ORDER BY id")] == ["vote_menu_119_2.xml"]


def test_a_second_sessions_refused_list_is_checked_against_the_first_sessions(people, site, refuse, tmp_path):
    refuse[LAST_MENU] = 403

    result = load_119_2(people, site, tmp_path, ("senate",))

    assert result["refused"] == {} and "119th Congress, session 2" in result["no_senate_list"]
    assert [r[0].rsplit("/", 1)[1] for r in people.execute("SELECT url FROM fetch_log ORDER BY id")] == ["vote_menu_119_2.xml", "vote_menu_119_1.xml"]


def test_the_bill_a_stored_vote_page_names_is_read_from_its_saved_page_and_linked(past_999, site, tmp_path):
    from sbm_data.loaders import roll_calls

    load_2007(past_999, site, tmp_path)
    unname(past_999)

    assert roll_calls.name_bills(past_999, tmp_path / "archive") == {"named": 2, "no_copy": 0}
    assert past_999.execute("SELECT id, bill_id, named_bill FROM vote_event WHERE roll_number >= 1000 ORDER BY id").fetchall() == [
        ("us-110-1-h-1000", "us-110-hr-1", "us-110-hr-1"), ("us-110-1-h-1001", None, "us-110-hres-1")]


def test_a_senate_vote_whose_file_names_no_congress_for_its_bill_is_on_a_bill_of_its_own_congress(people, site, tmp_path):
    from sbm_data.loaders import roll_calls

    people.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES ('us-108-hjres-2', 'us-house', '108', 'H.J.Res. 2')")
    people.commit()
    assert "document_congress" not in (site[0] / "legislative/LIS/roll_call_votes/vote1081/vote_108_1_00034.xml").read_text()

    roll_calls.load(people, tmp_path / "archive", 108, 1, senate_url=site[1], senate_delay=0, chambers=("senate",))

    assert people.execute("SELECT bill_id, named_bill FROM vote_event WHERE id = 'us-108-1-s-34'").fetchone() == ("us-108-hjres-2", "us-108-hjres-2")
