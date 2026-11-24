from conftest import ROSTER, SOURCES

PRESIDENT = "SELECT status FROM term WHERE office = 'President'"
STATE_SENATOR = "SELECT status FROM term WHERE person_id = 'ocd-person/11111111-1111-1111-1111-111111111111'"


def test_a_term_is_current_only_while_today_falls_inside_it(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    assert con.execute(PRESIDENT).fetchone()[0] == "current"
    assert con.execute(STATE_SENATOR).fetchone()[0] == "current"

    later = build.run(con, SOURCES, ROSTER, today="2030-06-01")
    assert con.execute(PRESIDENT).fetchone()[0] == "served"
    assert con.execute(STATE_SENATOR).fetchone()[0] == "served"
    assert later["changed"]["term"] == 2
