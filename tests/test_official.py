"""U.S. government notices: the titles of each office's own feed, and which of them a topic lists (sbm_data/loaders/official.py)."""
import os
import shutil

import pytest

from conftest import FIXTURES

STRIKE = {"day": "2026-12-28", "time": "01:57", "says": "A made-up strike.", "by": "Example News", "source": "https://example.org/a", "war_powers": "hostilities"}


@pytest.fixture
def feeds(web):
    """The real feed list, with each address on the test server and its file served there."""
    from sbm_data.loaders import official

    served, base = web
    for path in (FIXTURES / "official").iterdir():
        shutil.copy(path, served / path.name)
    names = {"official-white-house": "white-house", "official-war-news": "war-news", "official-war-releases": "war-releases",
             "official-state": "state-press", "official-embassy-havana": "embassy-havana", "official-travel": "travel-advisories"}
    return [feed._replace(url=f"{base}/{names[feed.source]}.xml") for feed in official.FEEDS]


def load(con, tmp_path, feeds, **options):
    """Runs the loader on the served feeds, every office asked unless the test sets some aside."""
    from sbm_data.loaders import official

    return official.load(con, tmp_path / "archive", feeds=feeds, **{"set_aside": (), **options})


def notice(con, title):
    return con.execute("SELECT source_id, title, day, clock, url FROM official_notice WHERE title LIKE %s", (title,)).fetchone()


def test_each_notice_keeps_its_offices_words_its_eastern_time_and_its_link(con, tmp_path, feeds):
    result = load(con, tmp_path, feeds)
    assert result["notices"] == {"official-white-house": 2, "official-war-news": 2, "official-war-releases": 4, "official-state": 2,
                                 "official-embassy-havana": 3, "official-travel": 2}
    assert result["refused"] == {}
    assert notice(con, "Security Alert%") == (
        "official-embassy-havana", "Security Alert, U.S. Embassy Havana (December 28, 2026)", "2026-12-28", "06:43",
        "https://cu.usembassy.gov/security-alert-u-s-embassy-havana-december-28-2026/")
    assert notice(con, "Health Alert%")[1] == "Health Alert – U.S. Embassy Havana, Cuba (December 16, 2026)"


def test_a_notice_whose_office_gives_only_a_day_has_no_time(con, tmp_path, feeds):
    load(con, tmp_path, feeds)
    assert notice(con, "Cuba - Level 2%")[2:4] == ("2025-05-07", None)


def test_a_second_run_on_unchanged_feeds_writes_nothing(con, tmp_path, feeds):
    from sbm_data import db

    load(con, tmp_path, feeds)
    db.changed.clear()
    load(con, tmp_path, feeds)
    assert sum(db.changed.values()) == 0


def test_a_title_its_office_changes_is_changed_here_and_one_that_leaves_the_feed_stays(con, tmp_path, feeds, web):
    load(con, tmp_path, feeds)
    path = web[0] / "travel-advisories.xml"
    text = path.read_text()
    first = text.index("<item>")
    path.write_text(text[:first] + text[text.index("<item>", first + 1):]
                    .replace("Level 2: Exercise Increased Caution", "Level 4: Do Not Travel").replace("Wed, 07 May 2025", "Mon, 28 Dec 2026"))
    os.utime(path, (4_000_000_000, 4_000_000_000))  # the server tells a changed file by its whole-second date
    load(con, tmp_path, feeds)
    assert notice(con, "Cuba - Level%")[1:3] == ("Cuba - Level 4: Do Not Travel", "2026-12-28")
    assert notice(con, "United Arab Emirates%") is not None


def test_a_source_that_refuses_ends_only_its_own_part(con, tmp_path, feeds, refuse):
    refuse["/state-press.xml"] = 403
    result = load(con, tmp_path, feeds)
    assert list(result["refused"]) == ["official-state"] and "403" in result["refused"]["official-state"]
    assert result["notices"]["official-state"] is None and result["notices"]["official-white-house"] == 2


def asked(con, source):
    """How many requests are on record for a source."""
    return con.execute("SELECT count(*) FROM fetch_log WHERE source_id = %s", (source,)).fetchone()[0]


def has_been(con, source, status, *hours_ago):
    """Records earlier requests to a source that all ended in one status, or in no answer for None."""
    con.execute("INSERT INTO source (id, name) VALUES (%s, %s) ON CONFLICT DO NOTHING", (source, source))
    for hours in hours_ago:
        con.execute("INSERT INTO fetch_log (source_id, url, status, requested_at) VALUES (%s, 'https://example.gov/feed', %s, now() - make_interval(hours => %s))", (source, status, hours))
    con.commit()


def test_a_source_that_turns_our_server_away_with_407_ends_only_its_own_part(con, tmp_path, feeds, refuse):
    refuse["/state-press.xml"] = 407
    result = load(con, tmp_path, feeds)
    assert "407" in result["refused"]["official-state"]
    assert result["notices"]["official-embassy-havana"] == 3 and result["notices"]["official-travel"] == 2


@pytest.mark.parametrize("status", [404, 500])
def test_a_source_that_fails_any_other_way_fails_the_run_by_name_after_the_others_are_stored(con, tmp_path, feeds, refuse, status):
    refuse["/state-press.xml"] = status
    with pytest.raises(ValueError, match=f"official-state.*{status}"):
        load(con, tmp_path, feeds)
    con.rollback()
    assert con.execute("SELECT count(*) FROM official_notice").fetchone() == (13,)


def test_a_source_that_has_refused_for_hours_fails_the_run_by_name_after_the_others_are_stored(con, tmp_path, feeds, refuse):
    has_been(con, "official-state", 407, 5, 4)
    refuse["/state-press.xml"] = 407
    with pytest.raises(ValueError, match="official-state.*refused"):
        load(con, tmp_path, feeds)
    con.rollback()
    assert notice(con, "Cuba - Level%") is not None


def test_a_source_that_has_refused_for_a_day_is_dropped_until_someone_asks_again(con, tmp_path, feeds):
    has_been(con, "official-state", 200, 60)
    has_been(con, "official-state", 407, 26, 12, 1)
    result = load(con, tmp_path, feeds)
    assert result["dropped"] == ["official-state"] and asked(con, "official-state") == 4
    assert result["notices"]["official-state"] is None and result["refused"] == {}
    assert load(con, tmp_path, feeds, again=("official-state",))["notices"]["official-state"] == 2
    assert load(con, tmp_path, feeds)["dropped"] == []


def test_a_source_that_only_goes_quiet_is_not_dropped(con, tmp_path, feeds, refuse):
    has_been(con, "official-state", None, 30, 1)
    refuse["/state-press.xml"] = None
    with pytest.raises(ValueError, match="official-state.*not answered"):
        load(con, tmp_path, feeds)
    assert asked(con, "official-state") == 3


def test_every_office_is_listed_with_a_page_for_readers_even_when_the_first_is_down(con, tmp_path, feeds, refuse):
    refuse["/white-house.xml"] = 500
    with pytest.raises(ValueError):
        load(con, tmp_path, feeds)
    con.rollback()
    pages = dict(con.execute("SELECT id, url FROM source WHERE id LIKE 'official-%'").fetchall())
    assert set(pages) == {feed.source for feed in feeds}
    assert pages["official-state"] == "https://www.state.gov/press-releases/" and pages["official-embassy-havana"] == "https://cu.usembassy.gov/news/"
    assert not [url for url in pages.values() if "feed" in url or "rss" in url.lower()]


@pytest.mark.parametrize("sent", ["<html><body>Technical Difficulties<br></body></html>", "<rss><channel><item><title>No link</title></item></channel></rss>",
                                  "<rss><channel><item><title>A title</title><link>javascript:alert(1)</link><pubDate>Mon, 28 Dec 2026 11:43:04 +0000</pubDate></item></channel></rss>",
                                  "<rss><channel></channel></rss>"])
def test_a_feed_that_cannot_be_read_fails_the_run_by_name_after_the_others_are_stored(con, tmp_path, feeds, web, sent):
    (web[0] / "white-house.xml").write_text(sent)
    with pytest.raises(ValueError, match="official-white-house"):
        load(con, tmp_path, feeds)
    con.rollback()
    assert con.execute("SELECT count(*) FROM official_notice WHERE source_id = 'official-white-house'").fetchone() == (0,)
    assert con.execute("SELECT count(*) FROM official_notice").fetchone() == (13,)


def test_the_two_state_department_hosts_that_need_it_get_our_name_in_the_form_crawlers_use():
    from sbm_data import fetch
    from sbm_data.loaders import official

    assert fetch.CRAWLER_AGENT == "Mozilla/5.0 (compatible; civic-data-collector/0.1; +https://shiningbeaconmedia.com)"
    assert {feed.source for feed in official.FEEDS if feed.agent == fetch.CRAWLER_AGENT} == {"official-state", "official-embassy-havana"}
    assert {feed.agent for feed in official.FEEDS} == {fetch.USER_AGENT, fetch.CRAWLER_AGENT}


@pytest.fixture
def followed(con, tmp_path, feeds):
    """The notices, and a topic opened on Dec. 28 with a fact that starts its clock that day."""
    from sbm_data import editorial

    load(con, tmp_path, feeds)
    editorial.open_topic(con, "cuba", "Cuba", "A. Made-up Editor")
    editorial.add_topic_facts(con, "cuba", [STRIKE], "A. Made-up Editor")
    return con


def listed(con):
    return [row[0] for row in con.execute("SELECT title FROM topic_notice WHERE topic_id = 'cuba' ORDER BY day DESC, clock DESC NULLS LAST")]


def test_a_topic_lists_the_notices_whose_title_holds_one_of_its_words_from_the_day_force_was_used(followed):
    from sbm_data import editorial

    assert listed(followed) == []
    editorial.watch_topic(followed, "cuba", ["Cuba", "Cuban", "Havana"], "A. Made-up Editor")
    assert listed(followed) == ["Fact Sheet: President Trump Takes Decisive Action to Eliminate Cuba’s Drone and Missile Threat to the American Homeland",
                                "Trump: Precision Strike 'Successful' Against Cuban Drone Threat", "Security Alert, U.S. Embassy Havana (December 28, 2026)"]


def test_a_word_matches_only_a_whole_word(followed):
    from sbm_data import editorial

    editorial.watch_topic(followed, "cuba", ["Cub", "Hav", "Drone and Miss"], "A. Made-up Editor")
    assert listed(followed) == []


def test_a_topics_words_need_a_named_editor_and_are_plain_words(followed):
    from sbm_data import editorial

    for words, editor in ((["Cuba"], ""), ([], "A. Made-up Editor"), (["Cuba|.*"], "A. Made-up Editor"), ([" "], "A. Made-up Editor")):
        with pytest.raises(ValueError):
            editorial.watch_topic(followed, "cuba", words, editor)
    assert listed(followed) == []


def test_the_offices_that_turn_the_collectors_away_are_set_aside():
    from sbm_data.loaders import official

    assert official.SET_ASIDE == {"official-state", "official-embassy-havana"}


def test_an_office_set_aside_is_not_asked_but_stays_listed_until_someone_asks_it_again(con, tmp_path, feeds):
    result = load(con, tmp_path, feeds, set_aside={"official-state"})
    assert result["set_aside"] == ["official-state"] and asked(con, "official-state") == 0
    assert con.execute("SELECT name FROM source WHERE id = 'official-state'").fetchone() == ("State Department",)
    assert load(con, tmp_path, feeds, set_aside={"official-state"}, again=("official-state",))["notices"]["official-state"] == 2
