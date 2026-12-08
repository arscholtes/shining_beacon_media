import json
import os
import re
import shutil
import time

import pytest

from conftest import FIXTURES, ROSTER, SOURCES

FLOOR = FIXTURES / "floor"


@pytest.fixture
def site(con, web):
    """People and two bills in the store; the three floor files served. Returns (directory, base URL)."""
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    for bill_id, body, identifier in (("us-119-hr-1", "us-house", "H.R. 1"), ("us-119-s-1", "us-senate", "S. 1")):
        con.execute("INSERT INTO bill (id, body_id, session, identifier) VALUES (%s, %s, '119', %s)", (bill_id, body, identifier))
    con.commit()
    shutil.copy(FLOOR / "floor.json", web[0] / "floor.json")
    shutil.copy(FLOOR / "floor_schedule.xml", web[0] / "floor_schedule.xml")
    shutil.copy(FLOOR / "week.xml", web[0] / "week.xml")
    shutil.copy(FLOOR / "gallery.json", web[0] / "gallery.json")
    return web


def replace(site, name, source):
    """Publish a new version of a served file, with a later modified time."""
    target = site[0] / name
    before = target.stat().st_mtime if target.exists() else 0
    target.write_bytes(source if isinstance(source, bytes) else (FLOOR / source).read_bytes())
    # HTTP dates count whole seconds, so a second version published in the same second would be answered "unchanged".
    later = max(time.time() + 5, before + 2)
    os.utime(target, (later, later))


def load(con, site, tmp_path, today="2026-11-24"):
    from sbm_data.loaders import floor

    result = floor.load(con, tmp_path / "archive", house_day_url=f"{site[1]}/floor.json",
                        senate_days_url=f"{site[1]}/floor_schedule.xml", week_url=f"{site[1]}/week.xml",
                        senate_log_url=f"{site[1]}/gallery.json", today=today)
    con.commit()
    return result


def status(con):
    return con.execute("SELECT body_id, in_session, convened_at, adjourned_at, next_convene_at, next_is_pro_forma"
                       " FROM chamber_status ORDER BY body_id").fetchall()


def test_each_chamber_shows_its_latest_day_and_when_it_returns(con, site, tmp_path):
    assert load(con, site, tmp_path) == {"house_actions": 2, "senate_days": 2, "schedule_items": 3, "senate_log": 0, "refused": {}}

    assert status(con) == [
        ("us-house", False, "2026-11-20T10:30:00", "2026-11-20T10:32:50", "2026-11-24T12:00:00", None),
        ("us-senate", False, "2026-11-20T10:00:00", "2026-11-20T17:17:00", "2026-11-24T15:00:00", True),
    ]
    assert con.execute("SELECT source_action_id, action_code, bill_id, acted_at FROM floor_action ORDER BY acted_at").fetchall() == [
        ("47070", "H20100", "us-119-hr-1", "2026-11-20T10:30:00"), ("47075", "H61000", None, "2026-11-20T10:32:50")]


def test_a_day_with_no_adjournment_yet_is_in_session(con, site, tmp_path):
    day = json.loads((FLOOR / "floor.json").read_text())
    day.update({"_id": "20261124", "startDate": "2026-11-24T12:00:00.000", "endDate": None, "subEvent": []})
    replace(site, "floor.json", json.dumps(day).encode())

    load(con, site, tmp_path)

    assert status(con)[0][:4] == ("us-house", True, "2026-11-24T12:00:00", None)


def test_the_weekly_schedule_keeps_when_each_item_was_added_and_removed(con, site, tmp_path):
    load(con, site, tmp_path)
    replace(site, "week.xml", "week-later.xml")

    load(con, site, tmp_path)

    rows = con.execute("SELECT source_item_id, legis_num, bill_id, category, added_at, removed_at, removed_at IS NOT NULL AND gone_from_file"
                       " FROM schedule_item WHERE week = '2026-11-16' ORDER BY source_item_id").fetchall()
    assert rows[0] == ("409831", "H.R. 1", "us-119-hr-1", "Items that may be considered under suspension of the rules",
                       "2026-11-11T10:29:14", "2026-11-17T08:00:00", False)
    assert rows[1][:3] == ("409832", "H.R. 7254", None) and rows[1][5] is not None and rows[1][6] is True
    assert rows[2][0] == "409840" and rows[2][5] is None
    assert rows[3][:3] == ("409850", "S. 1", "us-119-s-1") and rows[3][5] is None


def test_a_week_with_no_schedule_published_is_not_an_error(con, site, tmp_path):
    replace(site, "week.xml", "not-found.html")

    assert load(con, site, tmp_path)["schedule_items"] == 0


def test_a_floor_file_refused_or_unanswered_ends_only_its_own_part(con, site, refuse, tmp_path):
    refuse["/floor.json"] = 403
    refuse["/floor_schedule.xml"] = None

    result = load(con, site, tmp_path)

    host = site[1].removeprefix("http://")
    assert result["refused"] == {"house-floor-day": f"refused by {host} (403 Forbidden)", "senate-floor-days": f"no answer from {host}"}
    assert result["house_actions"] is None and result["senate_days"] is None and result["schedule_items"] > 0


def test_a_scheduled_bill_becomes_an_event_once(con, site, tmp_path):
    from sbm_data.events import detect

    load(con, site, tmp_path)

    assert detect(con) == {"bill_introduced": 2, "vote_scheduled": 1}
    assert con.execute("SELECT key, entity_type, entity_id, occurred_at FROM event WHERE event_type = 'vote_scheduled'").fetchall() == [
        ("vote_scheduled:us-house:409831", "bill", "us-119-hr-1", "2026-11-16")]
    assert detect(con) == {}


def test_the_week_is_the_monday_of_the_given_day():
    from sbm_data.loaders import floor

    assert floor.house_week_url("2026-11-24").endswith("file=/billsthisweek/20261123/20261123.xml")
    assert floor.house_week_url("2026-11-16").endswith("file=/billsthisweek/20261116/20261116.xml")


def gallery(site, post, newest_dropped):
    """Serves the Gallery's posts as they stood before the newest lines of one post were added.

    The Gallery adds each line at the top of the day's post, so the post earlier in the day is the same post without its
    top lines. newest_dropped: how many timed lines to leave off the top of post `post`.
    """
    posts = json.loads((FLOOR / "gallery.json").read_text())
    for p in posts:
        if p["id"] != post:
            continue
        dropped, kept = 0, []
        for block in re.split(r"(?=<p\b)", p["content"]["rendered"]):
            if dropped < newest_dropped and re.match(r"<p\b[^>]*>\d{1,2}[:;]\d{2}", block):
                dropped += 1
                continue
            kept.append(block)
        assert dropped == newest_dropped, f"post {post} has fewer than {newest_dropped} timed lines"
        p["content"]["rendered"] = "".join(kept)
    replace(site, "gallery.json", json.dumps(posts).encode())


def senate(con):
    """Returns the Senate's row of chamber_status, with the columns the Gallery's log adds."""
    return con.execute("SELECT in_session, convened_at, adjourned_at, next_convene_at, next_is_pro_forma, source_id, log_at, log_said"
                       " FROM chamber_status WHERE body_id = 'us-senate'").fetchone()


def log_lines(con):
    """Returns the Senate floor actions read from the Gallery's log, oldest first, as (id, time, words)."""
    return con.execute("SELECT source_action_id, acted_at, description FROM floor_action"
                       " WHERE body_id = 'us-senate' AND source_id = 'senate-floor-log' ORDER BY source_action_id").fetchall()


def test_a_days_gallery_log_loads_one_senate_floor_action_per_timed_line_with_its_time_and_words(con, site, tmp_path):
    assert load(con, site, tmp_path, today="2026-12-07")["senate_log"] == 14

    lines = log_lines(con)
    assert len(lines) == 14
    assert lines[0] == ("168598-000", "2026-12-07T15:00:00", "The Senate is in session and are now in a period of morning business.")
    assert lines[-1] == ("168598-013", "2026-12-07T18:54:00", "The Senate stands adjourned until 10:00 a.m. on Tuesday, December 8, 2026.")
    assert not any(words.startswith("The Senate will convene") for _, _, words in lines)


def test_loading_the_same_gallery_log_again_writes_nothing(con, site, tmp_path):
    from sbm_data import db

    load(con, site, tmp_path, today="2026-12-07")
    db.changed.clear()
    load(con, site, tmp_path, today="2026-12-07")

    assert dict(db.changed) == {}


def test_a_line_whose_time_cannot_be_read_exactly_is_kept_with_no_time_and_noted_once(con, site, tmp_path):
    from sbm_data import editorial

    load(con, site, tmp_path, today="2026-11-19")

    assert ("167936-004", None, "10;43 a.m. Senator Barrasso spoke on health care in rural America.") in log_lines(con)
    assert editorial.note_oddities(con) == {"floor_log_time": 1}
    assert editorial.note_oddities(con) == {}
    assert con.execute("SELECT key FROM review_item WHERE key LIKE 'floor_log_time:%'").fetchall() == [("floor_log_time:us-senate:167936-004",)]


def test_with_no_gallery_post_for_the_day_nothing_is_loaded_and_senate_gov_decides(con, site, tmp_path):
    assert load(con, site, tmp_path, today="2026-12-05")["senate_log"] == 0

    assert senate(con) == (False, "2026-11-20T10:00:00", "2026-11-20T17:17:00", "2026-11-24T15:00:00", True, "senate-floor-days", None, None)


# senate.gov's file records a sitting only once it is over, so until then the Gallery's log is the only word that the Senate sits.
def test_a_shorter_copy_of_the_days_post_takes_no_line_away(con, site, tmp_path):
    gallery(site, 168598, newest_dropped=0)
    load(con, site, tmp_path, today="2026-12-07")
    gallery(site, 168598, newest_dropped=9)
    load(con, site, tmp_path, today="2026-12-07")

    assert len(log_lines(con)) == 14


def test_the_gallery_log_is_asked_for_past_the_sites_cache(con, site, tmp_path, monkeypatch):
    from sbm_data import fetch as fetching
    from sbm_data.loaders import floor

    asked = []

    def recording(con, source_id, url, archive_dir, **options):
        asked.append((source_id, options))
        return fetching.fetch(con, source_id, url, archive_dir, **options)

    monkeypatch.setattr(floor, "fetch", recording)
    load(con, site, tmp_path, today="2026-12-07")

    assert ("senate-floor-log", {"fresh": True}) in asked


def test_the_senate_sits_from_its_first_logged_line_until_a_line_says_it_stands_adjourned(con, site, tmp_path):
    replace(site, "floor_schedule.xml", "floor_schedule-dec3.xml")
    gallery(site, 168598, newest_dropped=9)
    load(con, site, tmp_path, today="2026-12-07")

    assert senate(con) == (True, "2026-12-07T15:00:00", None, None, None, "senate-floor-log",
                           "2026-12-07T15:58:00", "Senator Wicker spoke on defense spending.")

    gallery(site, 168598, newest_dropped=0)
    load(con, site, tmp_path, today="2026-12-07")

    assert senate(con) == (False, "2026-12-07T15:00:00", "2026-12-07T18:54:00", None, None, "senate-floor-log",
                           "2026-12-07T18:54:00", "The Senate stands adjourned until 10:00 a.m. on Tuesday, December 8, 2026.")


def test_a_recess_takes_the_senate_out_and_its_return_brings_it_back(con, site, tmp_path):
    replace(site, "floor_schedule.xml", "floor_schedule-nov16.xml")
    gallery(site, 167783, newest_dropped=11)
    load(con, site, tmp_path, today="2026-11-17")

    assert senate(con) == (False, "2026-11-17T10:00:00", "2026-11-17T12:00:00", None, None, "senate-floor-log",
                           "2026-11-17T12:00:00", "The Senate stands in recess until 2:15 p.m.")

    gallery(site, 167783, newest_dropped=10)
    load(con, site, tmp_path, today="2026-11-17")

    assert senate(con)[:4] == (True, "2026-11-17T14:15:00", None, None)


def test_once_senate_gov_records_the_sitting_the_log_before_its_adjournment_no_longer_counts(con, site, tmp_path):
    replace(site, "floor_schedule.xml", "floor_schedule-dec7.xml")
    load(con, site, tmp_path, today="2026-12-07")

    assert senate(con) == (False, "2026-12-07T15:00:00", "2026-12-07T18:54:00", "2026-12-08T10:00:00", None, "senate-floor-days", None, None)


# Each line is the Gallery's own, from its posts between Jul 29 and Dec 7, 2026.
@pytest.mark.parametrize("words, sitting", [
    ("The Senate stands adjourned until 3:00 p.m. on Monday, December 7, 2026.", False),
    ("The Senate stands in recess until 2:15 p.m.", False),
    ("The Senate is now in recess.", False),
    ("The Senate returned from recess and now stands in recess until 3:30 p.m.", False),
    ("The Senate adjourned.", False),
    ("The Senate adjourned until 10:00 a.m. on Tuesday, September 15th.", False),
    ("The Senate has adjourned until 10:00 a.m. on Thursday, July 30th, 2026. Following Leader Remarks, the Senate will proceed to "
     "executive session to resume consideration of S. Res. 817, a resolution providing for the en bloc consideration of nominees.", False),
    ("The Senate recessed until 2:15 p.m.", False),
    ("The Senate stands adjourned under the provisions of S.Res.913, as a further mark of respect to the former Senator Nancy Kassebaum. "
     "The Senate will convene on Tuesday, September 29th at 10:00 a.m. Following Leader remarks, the Senate will be in a period of "
     "Morning Business with Senators permitted to speak therein for up to 10 minutes each.", False),
    ("The Senate convened for a pro forma session. Senator Crapo presided, and no business was conducted. Other than pro forma "
     "sessions, the Senate stands adjourned until Mon, Nov. 9 at 3:00 p.m.", False),
    ("The Senate returned from recess.", True),
    ("The Senate is now in session and is in a period of morning business.", True),
    ("The Senate convened.", True),
    ("The Senate began a roll call vote on the motion to invoke cloture on S.Res. 979, Executive Calendar #7, En Bloc Nominations.", True),
    ("The Senate is now voting on the confirmation of Daniel Lewis Ballou to be United States District Judge for the Eastern District of Kentucky.", True),
    ("Senator Moreno began wrap up and the following was achieved:", True),
])
def test_every_way_the_gallery_says_the_senate_is_out_takes_it_out_and_nothing_else_does(con, site, tmp_path, words, sitting):
    replace(site, "floor_schedule.xml", "floor_schedule-nov16.xml")
    load(con, site, tmp_path)
    con.execute("INSERT INTO floor_action (body_id, source_action_id, acted_at, description, source_id)"
                " VALUES ('us-senate', '1-000', '2026-11-17T12:00:00', %s, 'senate-floor-log')", (words,))

    assert senate(con)[0] is sitting
