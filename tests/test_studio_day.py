"""What the evening writer is told about the studio's day: a short list of safe facts, whose turn it is, and who is in."""
import pytest

from sbm_data import backstage, studio_day
from test_backstage import strip, week

MONDAY, TUESDAY = "2026-11-02", "2026-11-03"


@pytest.fixture
def store(con):
    """A store with the two chambers in it, which every fact about the floor hangs from."""
    con.execute("INSERT INTO source (id, name) VALUES ('test', 'A test source') ON CONFLICT DO NOTHING")
    con.execute("INSERT INTO jurisdiction (id, name, type) VALUES ('us', 'United States', 'country') ON CONFLICT DO NOTHING")
    for body, name in (("us-house", "U.S. House"), ("us-senate", "U.S. Senate")):
        con.execute("INSERT INTO body (id, jurisdiction_id, branch, name) VALUES (%s, 'us', 'legislative', %s) ON CONFLICT DO NOTHING", (body, name))
    con.commit()
    return con


def vote(con, number, body="us-house", date=MONDAY):
    con.execute("INSERT INTO vote_event (id, body_id, date, roll_number, question, result, source_id) VALUES (%s, %s, %s, %s, 'On Passage', 'Passed', 'test')",
                (f"us-119-2-{body[3]}-{number}", body, date, number))


def video(con, title, date=MONDAY, show="yea-or-nay"):
    con.execute("INSERT INTO bill (id, identifier, title) VALUES ('us-119-hr-1', 'H.R. 1', 'A test bill') ON CONFLICT DO NOTHING")
    con.execute("INSERT INTO media_item (id, kind, title, published) VALUES (%s, 'episode', %s, %s)", (title, title, date))
    con.execute("INSERT INTO episode (media_id, show_id, edition, bill_id, question) VALUES (%s, %s, %s, 'us-119-hr-1', 'Yea or nay?')", (title, show, "house" if show == "yea-or-nay" else None))


def test_the_days_votes_are_counted_by_chamber_and_come_from_the_floor_page(store):
    for n in (1, 2, 3):
        vote(store, n)
    vote(store, 9, body="us-senate")
    vote(store, 4, date="2026-11-01")
    assert studio_day.facts(store, MONDAY) == [
        {"says": "On Monday the House took 3 recorded votes.", "from": "/floor"},
        {"says": "On Monday the Senate took 1 recorded vote.", "from": "/floor"}]


def test_a_video_that_went_up_that_day_is_a_fact_from_its_shows_page(store):
    video(store, "Clean Water Act")
    video(store, "An older one", date="2026-10-30")
    assert studio_day.facts(store, MONDAY) == [{"says": "On Monday Yea or Nay put up a new video, “Clean Water Act”.", "from": "/shows/yea-or-nay"}]


@pytest.mark.parametrize("title", ["The U.S. Strike on Cuba: What We Know So Far", "Texas Wildfire Tax Relief", "Missile Defense Act", "Relief for the Families of Fallen Troops"])
def test_a_video_about_something_nobody_jokes_about_never_reaches_the_writer(store, title):
    video(store, title)
    assert studio_day.facts(store, MONDAY) == []


def test_a_video_on_a_bill_a_war_story_follows_never_reaches_the_writer_whatever_it_is_called(store):
    video(store, "A Joint Resolution")
    store.execute("INSERT INTO topic (id, name, opened_by) VALUES ('a-war', 'A war', 'An Editor')")
    store.execute("INSERT INTO topic_bill (topic_id, bill_id, added_by) VALUES ('a-war', 'us-119-hr-1', 'An Editor')")
    assert len(studio_day.facts(store, MONDAY)) == 1
    store.execute("INSERT INTO topic_fact (topic_id, day, clock, says, said_by, source_url, war_powers_step, added_by) VALUES ('a-war', '2026-11-01', '01:00', 'It began.', 'A paper', 'https://example.org', 'hostilities', 'An Editor')")
    assert studio_day.facts(store, MONDAY) == []


def test_when_each_chamber_is_back_is_a_fact(store):
    store.execute("""INSERT INTO floor_day (body_id, convened_at, adjourned_at, next_convene_at, next_is_pro_forma, source_id)
                     VALUES ('us-house', '2026-11-02T10:00:00', '2026-11-02T18:00:00', '2026-11-05T15:00:00', false, 'test'),
                            ('us-senate', '2026-11-02T10:00:00', '2026-11-02T18:00:00', '2026-11-03T12:00:00', true, 'test')""")
    assert studio_day.facts(store, MONDAY) == [
        {"says": "The House is back Thursday at 3 p.m.", "from": "/floor"},
        {"says": "The Senate is back Tuesday at noon, for a pro forma session.", "from": "/floor"}]


def test_a_day_before_the_last_sitting_is_not_told_what_was_scheduled_later(store):
    store.execute("""INSERT INTO floor_day (body_id, convened_at, adjourned_at, next_convene_at, next_is_pro_forma, source_id)
                     VALUES ('us-house', '2026-11-05T15:00:00', '2026-11-05T18:00:00', '2026-11-09T12:00:00', false, 'test')""")
    assert studio_day.facts(store, MONDAY) == []


def test_a_day_with_nothing_in_the_record_has_no_facts(store):
    assert studio_day.facts(store, MONDAY) == []


def test_every_fact_passes_the_strips_own_check(store):
    vote(store, 1)
    video(store, "Clean Water Act")
    assert backstage.check(strip(facts=studio_day.facts(store, MONDAY))) == []


def test_the_studio_that_has_waited_longest_is_next(store):
    shows = list(backstage.SHOWS)
    assert studio_day.turn(store, TUESDAY) == shows[0]
    for n, show in enumerate(shows[:-1], 1):
        backstage.store(store, week(strip(date=f"2026-10-{n + 9:02d}", show=show)))
    assert studio_day.turn(store, TUESDAY) == shows[-1]
    backstage.store(store, week(strip(date="2026-10-20", show=shows[-1])))
    assert studio_day.turn(store, TUESDAY) == shows[0]


def test_the_brief_is_for_the_next_morning_and_names_only_people_who_are_in(store):
    vote(store, 1)
    brief = studio_day.brief(store, MONDAY)
    assert (brief["date"], brief["about"]) == (TUESDAY, MONDAY)
    assert brief["facts"] == studio_day.facts(store, MONDAY)
    names = {person["id"] for person in brief["people"]}
    assert "mags" in names and "becs" in names and not names & {"dot", "theo"}


def test_the_brief_carries_the_last_strips_so_the_story_goes_on(store):
    backstage.store(store, week(strip(date="2026-11-01"), strip(date=MONDAY)))
    told = studio_day.brief(store, MONDAY)["story"]
    assert [day["date"] for day in told] == ["2026-11-01", MONDAY]
    assert told[0]["lines"] == strip()["lines"]


def test_the_brief_holds_nothing_but_what_is_on_the_list(store):
    assert set(studio_day.brief(store, MONDAY)) == {"date", "about", "show", "facts", "people", "story"}
