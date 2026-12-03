import json
import os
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
    return web


def replace(site, name, source):
    """Publish a new version of a served file, with a later modified time."""
    target = site[0] / name
    target.write_bytes(source if isinstance(source, bytes) else (FLOOR / source).read_bytes())
    later = time.time() + 5
    os.utime(target, (later, later))


def load(con, site, tmp_path):
    from sbm_data.loaders import floor

    result = floor.load(con, tmp_path / "archive", house_day_url=f"{site[1]}/floor.json",
                        senate_days_url=f"{site[1]}/floor_schedule.xml", week_url=f"{site[1]}/week.xml")
    con.commit()
    return result


def status(con):
    return con.execute("SELECT body_id, in_session, convened_at, adjourned_at, next_convene_at, next_is_pro_forma"
                       " FROM chamber_status ORDER BY body_id").fetchall()


def test_each_chamber_shows_its_latest_day_and_when_it_returns(con, site, tmp_path):
    assert load(con, site, tmp_path) == {"house_actions": 2, "senate_days": 2, "schedule_items": 3, "refused": {}}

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
