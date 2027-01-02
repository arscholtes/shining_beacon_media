"""What a vote job must have done for its run to count: every roll call the House floor named is stored, and every vote the
Senate lists was stored or asked for."""
import shutil
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

# people and site are the roll-call tests' fixtures, used here by name
from test_roll_calls import VOTES, load, people, senate_has_not_published, senate_lists, site

SESSION_DAY = date(2025, 2, 11)  # a day of the 119th Congress's first session, which the fixture votes are from
EASTERN = ZoneInfo("America/New_York")
PENDING = "On motion to suspend the rules and agree to the Senate amendments Roll Call {} - 2/3 Yea and Nay vote pending."


def floor_names(con, roll, at):
    """Records the House floor summary's line that starts roll call `roll`, at `at` (Eastern, as the summary writes it)."""
    con.execute("INSERT INTO floor_action (body_id, source_action_id, acted_at, description) VALUES ('us-house', %s, %s, %s)",
                (f"made-up-{roll}-{at}", at, PENDING.format(roll)))
    con.commit()


def minutes_ago(minutes):
    """Returns the Eastern time `minutes` ago, written as the floor summary writes it."""
    return (datetime.now(EASTERN) - timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%S")


def started(con):
    """Returns the database's clock now, as a run's start is recorded."""
    moment = con.execute("SELECT clock_timestamp()").fetchone()[0]
    con.commit()
    return moment


def hourly(con, since, root):
    """Runs the hourly vote job's check."""
    from sbm_data import checks

    return checks.votes(con, since, root, lag="90 minutes", asks_senate=True, today=SESSION_DAY)


def archived_menu(con):
    """Returns the archived copy of the Senate's vote list that the last run fetched."""
    return Path(con.execute("SELECT archive_path FROM fetch_log WHERE url LIKE '%%/vote_menu_119_1.xml' ORDER BY id DESC").fetchone()[0])


def test_a_roll_call_the_house_floor_named_long_ago_that_is_not_stored_fails_the_check_by_number(people, site, tmp_path):
    since = started(people)
    load(people, site, tmp_path)
    floor_names(people, 3, minutes_ago(120))
    assert "roll call 3" in hourly(people, since, tmp_path)


def test_a_roll_call_named_inside_the_wait_is_still_being_published_and_passes(people, site, tmp_path):
    since = started(people)
    load(people, site, tmp_path)
    floor_names(people, 3, minutes_ago(30))
    assert hourly(people, since, tmp_path) is None


def test_a_roll_call_the_floor_named_that_is_stored_passes(people, site, tmp_path):
    since = started(people)
    load(people, site, tmp_path)
    floor_names(people, 1, "2025-02-11T18:20:00")
    assert hourly(people, since, tmp_path) is None


def test_a_roll_call_number_stored_from_another_year_does_not_count_for_one_named_this_year(people, site, tmp_path):
    since = started(people)
    load(people, site, tmp_path)
    floor_names(people, 1, minutes_ago(120))
    assert "roll call 1" in hourly(people, since, tmp_path)


def test_the_job_that_runs_while_a_chamber_sits_waits_less_than_the_hourly_one(people, site, tmp_path):
    from sbm_data import checks

    since = started(people)
    load(people, site, tmp_path)
    floor_names(people, 3, minutes_ago(60))
    assert "roll call 3" in checks.votes(people, since, tmp_path, lag="45 minutes", asks_senate=False)
    assert hourly(people, since, tmp_path) is None


def test_an_hourly_run_that_did_not_ask_the_senate_for_its_list_fails_and_the_sitting_one_need_not(people, site, tmp_path):
    from sbm_data import checks
    from sbm_data.loaders import roll_calls

    since = started(people)
    roll_calls.load(people, tmp_path / "archive", 119, 1, house_url=site[1], senate_url=site[1], delay=0, senate_delay=0, chambers=("house",))
    assert "did not ask the Senate" in hourly(people, since, tmp_path)
    assert checks.votes(people, since, tmp_path, lag="45 minutes", asks_senate=False) is None


def test_a_vote_the_senate_lists_that_the_run_never_asked_for_fails_by_number(people, site, tmp_path):
    since = started(people)
    load(people, site, tmp_path)
    menu = archived_menu(people)
    text = menu.read_text()
    entry = text[text.index("<vote>"):text.index("</vote>") + len("</vote>")]
    menu.write_text(text.replace("</votes>", entry.replace("<vote_number>00001<", "<vote_number>00002<") + "</votes>"))
    assert "<vote_number>00002<" in menu.read_text()
    assert "vote 2" in hourly(people, since, tmp_path)


def test_a_vote_the_senate_lists_and_has_not_published_yet_passes_once_the_run_asked_for_it(people, site, tmp_path):
    since = started(people)
    senate_lists(site, 2)
    senate_has_not_published(site, 2)
    assert load(people, site, tmp_path)["senate_waiting"] == [2]
    assert hourly(people, since, tmp_path) is None


def test_a_senate_list_that_holds_no_votes_while_we_hold_some_for_its_session_fails(people, site, tmp_path):
    since = started(people)
    load(people, site, tmp_path)
    menu = archived_menu(people)
    text = menu.read_text()
    menu.write_text(text[:text.index("<votes>")] + "<votes>\n  </votes>\n</vote_summary>\n")
    assert "<vote>" not in menu.read_text()
    assert "held no votes" in hourly(people, since, tmp_path)


def test_a_run_that_loaded_every_vote_passes(people, site, tmp_path):
    since = started(people)
    load(people, site, tmp_path)
    floor_names(people, 2, "2025-01-03T13:00:00")
    assert hourly(people, since, tmp_path) is None


def house_sits(con, sitting=True):
    """Records a House sitting that began two hours ago, still going unless `sitting` is False."""
    from sbm_data.db import add_source

    add_source(con, "house-floor-day", "House floor proceedings for the current day", "https://live.house.gov/data/floor.json", "public domain")
    con.execute("INSERT INTO floor_day (body_id, convened_at, adjourned_at, source_id) VALUES ('us-house', %s, %s, 'house-floor-day')",
                (minutes_ago(120), None if sitting else minutes_ago(30)))
    con.commit()


def asked(con, source, status, minutes):
    """Records a request to `source` `minutes` ago that ended in `status`, or in no answer for None."""
    con.execute("INSERT INTO fetch_log (source_id, url, status, requested_at) VALUES (%s, 'https://example.gov/file', %s, now() - make_interval(mins => %s))",
                (source, status, minutes))
    con.commit()


def floor_check(con):
    from sbm_data import checks

    return checks.floor(con, started(con), Path("."))


def test_while_the_house_sits_a_floor_run_fails_when_its_floor_file_has_not_answered_for_15_minutes(people):
    house_sits(people)
    asked(people, "house-floor-day", 200, 20)
    asked(people, "house-floor-day", 503, 15)
    asked(people, "house-floor-day", None, 10)
    asked(people, "house-floor-day", 503, 5)
    assert "the House is sitting and its floor file has not answered since" in floor_check(people)


def test_while_the_house_sits_a_floor_file_that_answered_in_the_last_15_minutes_passes_changed_or_not(people):
    house_sits(people)
    asked(people, "house-floor-day", 200, 20)
    asked(people, "house-floor-day", 304, 4)
    assert floor_check(people) is None


def test_while_the_house_is_out_its_unanswered_floor_file_is_left_to_the_loader_to_count(people):
    house_sits(people, sitting=False)
    asked(people, "house-floor-day", 200, 90)
    asked(people, "house-floor-day", 503, 5)
    assert floor_check(people) is None


def test_the_senates_floor_sources_keep_the_loaders_three_hours_and_do_not_fail_the_floor_check(people):
    from sbm_data.db import add_source

    add_source(people, "senate-floor-days", "Senate session days", "https://www.senate.gov/", "public domain")
    people.execute("INSERT INTO floor_day (body_id, convened_at, source_id) VALUES ('us-senate', %s, 'senate-floor-days')", (minutes_ago(180),))
    people.commit()
    asked(people, "senate-floor-days", 403, 100)
    asked(people, "senate-floor-days", 403, 5)
    assert floor_check(people) is None


def official_check(con):
    from sbm_data import checks

    return checks.official(con, started(con), Path("."))


def test_an_official_run_that_no_longer_asks_a_source_for_refusing_us_fails_naming_it(con):
    from test_official import has_been

    has_been(con, "official-white-house", 200, 60)
    has_been(con, "official-white-house", 407, 26, 12, 1)
    assert "the White House has refused us for 25 h 0 min, so the run no longer asks it" in official_check(con)


def test_an_official_run_passes_while_a_source_refuses_for_less_than_a_day(con):
    from test_official import has_been

    has_been(con, "official-state", 200, 6)
    has_been(con, "official-state", 407, 5, 1)
    has_been(con, "official-white-house", 200, 0)
    assert official_check(con) is None


def test_an_office_set_aside_does_not_fail_the_official_check(con):
    from test_official import has_been

    has_been(con, "official-state", 200, 60)
    has_been(con, "official-state", 407, 26, 12, 1)
    assert official_check(con) is None


def history_asked(con, tmp_path, congress, session):
    """Records the nightly history job asking the Senate for a past session's list of votes, as fetch() records a download."""
    menu = tmp_path / f"vote_menu_{congress}_{session}.xml"
    shutil.copy(VOTES / "legislative/LIS/roll_call_lists/vote_menu_119_1.xml", menu)
    con.execute("INSERT INTO fetch_log (source_id, url, status, archive_path) VALUES ('senate-votes', %s, 200, %s)",
                (f"https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_{congress}_{session}.xml", str(menu)))
    con.commit()


def test_a_sitting_run_that_asked_nothing_is_not_judged_by_a_past_sessions_list_the_history_job_asked_for(people, site, tmp_path):
    from sbm_data import checks

    load(people, site, tmp_path)
    since = started(people)
    history_asked(people, tmp_path, 118, 2)
    assert checks.votes(people, since, tmp_path, lag="45 minutes", asks_senate=False) is None


def test_an_hourly_run_that_did_not_ask_the_senate_fails_even_when_the_history_job_asked_for_a_past_sessions_list(people, site, tmp_path):
    from sbm_data.loaders import roll_calls

    since = started(people)
    roll_calls.load(people, tmp_path / "archive", 119, 1, house_url=site[1], senate_url=site[1], delay=0, senate_delay=0, chambers=("house",))
    history_asked(people, tmp_path, 118, 2)
    assert "did not ask the Senate" in hourly(people, since, tmp_path)


def test_a_senate_list_for_another_session_passes_in_the_sessions_first_month_and_fails_after(people, site, tmp_path):
    from sbm_data import checks
    from sbm_data.loaders import roll_calls

    lists = site[0] / "legislative/LIS/roll_call_lists"
    shutil.copy(lists / "vote_menu_119_1.xml", lists / "vote_menu_120_1.xml")
    since = started(people)
    roll_calls.load(people, tmp_path / "archive", 120, 1, senate_url=site[1], senate_delay=0, chambers=("senate",), today=date(2027, 1, 4))
    people.commit()
    check = lambda today: checks.votes(people, since, tmp_path, lag="90 minutes", asks_senate=True, today=today)

    assert check(date(2027, 1, 4)) is None
    assert "119th Congress, session 1" in check(date(2027, 2, 3))


def test_a_senate_list_for_another_session_fails_the_check_once_we_hold_a_vote_of_the_session(people, site, tmp_path):
    from sbm_data import checks
    from sbm_data.loaders import roll_calls

    lists = site[0] / "legislative/LIS/roll_call_lists"
    shutil.copy(lists / "vote_menu_119_1.xml", lists / "vote_menu_120_1.xml")
    since = started(people)
    roll_calls.load(people, tmp_path / "archive", 120, 1, senate_url=site[1], senate_delay=0, chambers=("senate",), today=date(2027, 1, 4))
    people.execute("INSERT INTO vote_event (id, body_id, congress, session, roll_number) VALUES ('us-120-1-s-1', 'us-senate', 120, 1, 1)")
    people.commit()

    assert "119th Congress, session 1" in checks.votes(people, since, tmp_path, lag="90 minutes", asks_senate=True, today=date(2027, 1, 4))
