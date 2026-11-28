import os
import shutil
import subprocess
import sys

import yaml

from conftest import ROOT, ROSTER, SOURCES

TABLES = ("jurisdiction", "body", "person", "term", "term_congress", "contact", "social_account",
          "committee", "committee_membership", "court_coverage", "congress", "source", "person_identifier")


def counts(con):
    return {t: con.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in TABLES}


def test_second_build_changes_nothing(con):
    from sbm_data import build

    first = build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    before = counts(con)
    second = build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()

    assert sum(first["changed"].values()) > 0
    assert before["person"] == 21
    assert counts(con) == before
    assert dict(second["changed"]) == {}
    assert dict(first["removed"]) == {} and dict(second["removed"]) == {}


JANE = "ocd-person/11111111-1111-1111-1111-111111111111"
JANE_FILE = "people/data/in/legislature/Jane-Doe-11111111-1111-1111-1111-111111111111.yml"


def sources_copy(tmp_path):
    copy = tmp_path / "sources"
    shutil.copytree(SOURCES, copy)
    return copy


def edit(path, change):
    data = yaml.safe_load(path.read_text())
    change(data)
    path.write_text(yaml.safe_dump(data, sort_keys=False))


def built_twice(con, sources, change):
    from sbm_data import build

    build.run(con, sources, ROSTER, today="2026-11-23")
    change()
    return build.run(con, sources, ROSTER, today="2026-11-23")


def test_a_term_whose_end_date_the_source_moved_is_one_term(con, tmp_path):
    sources = sources_copy(tmp_path)
    built_twice(con, sources, lambda: edit(sources / JANE_FILE, lambda p: p["roles"][0].update(end_date="2026-06-30")))
    assert con.execute("SELECT end_date, status FROM term WHERE person_id = %s", (JANE,)).fetchall() == [("2026-06-30", "served")]


def test_a_term_the_source_dropped_is_removed_with_its_congresses(con, tmp_path):
    sources = sources_copy(tmp_path)
    current = sources / "congress-legislators/legislators-current.yaml"
    from sbm_data import build

    build.run(con, sources, ROSTER, today="2026-11-23")
    first = con.execute("SELECT id FROM term WHERE person_id = 'R000001' AND start_date = '2023-01-03'").fetchone()[0]
    assert con.execute("SELECT count(*) FROM term_congress WHERE term_id = %s", (first,)).fetchone()[0] == 1
    edit(current, lambda people: people[1]["terms"].pop(0))
    build.run(con, sources, ROSTER, today="2026-11-23")

    assert con.execute("SELECT start_date FROM term WHERE person_id = 'R000001' AND source_id = 'congress-legislators'").fetchall() == [
        ("2025-01-03",)]
    assert con.execute("SELECT count(*) FROM term_congress WHERE term_id = %s", (first,)).fetchone()[0] == 0
    assert con.execute("SELECT count(*) FROM term WHERE person_id = 'R000001' AND status = 'elect'").fetchone()[0] == 1


def test_committee_seats_the_sources_dropped_are_removed(con, tmp_path):
    sources = sources_copy(tmp_path)

    def change():
        edit(sources / "congress-legislators/committee-membership-current.yaml", lambda c: c.pop("SSEX01"))
        edit(sources / "people/data/in/committees/Senate-Examples-66666666.yml", lambda c: c.update(members=[]))

    built_twice(con, sources, change)
    seats = con.execute("SELECT committee_id, person_id FROM committee_membership ORDER BY 1").fetchall()
    assert seats == [("SSEX", "S000001")]


def test_contacts_and_accounts_the_sources_dropped_are_removed(con, tmp_path):
    sources = sources_copy(tmp_path)

    def change():
        edit(sources / "congress-legislators/legislators-current.yaml", lambda people: people[0]["terms"][-1].pop("phone"))
        edit(sources / "congress-legislators/legislators-social-media.yaml", lambda s: s[0]["social"].pop("youtube"))
        edit(sources / JANE_FILE, lambda p: (p.pop("email"), p["ids"].pop("twitter")))

    built_twice(con, sources, change)
    contacts = lambda pid: {r for r in con.execute("SELECT kind, value FROM contact WHERE person_id = %s", (pid,))}
    assert ("phone", "202-555-0100") not in contacts("S000001") and ("website", "https://www.senator.example") in contacts("S000001")
    assert ("email", "jane.doe@statehouse.example") not in contacts(JANE) and ("phone", "317-555-0100") in contacts(JANE)
    accounts = {r for r in con.execute("SELECT person_id, platform FROM social_account")}
    assert accounts == {("S000001", "x"), ("S000001", "bluesky")}


def test_a_person_the_source_dropped_keeps_their_row_and_is_counted(con, tmp_path):
    sources = sources_copy(tmp_path)
    second = built_twice(con, sources, lambda: (sources / JANE_FILE).unlink())

    assert con.execute("SELECT name FROM person WHERE id = %s", (JANE,)).fetchall() == [("Jane Doe",)]
    assert con.execute("SELECT count(*) FROM person_identifier WHERE person_id = %s", (JANE,)).fetchone()[0] == 1
    assert con.execute("SELECT count(*) FROM term WHERE person_id = %s", (JANE,)).fetchone()[0] == 0
    assert second["steps"]["states, DC, PR + mayors"][0]["unlisted"] == 1


def test_an_account_with_posts_is_kept_when_the_source_drops_it(con, tmp_path):
    sources = sources_copy(tmp_path)
    from sbm_data import build

    build.run(con, sources, ROSTER, today="2026-11-23")
    account = con.execute("SELECT id FROM social_account WHERE platform = 'youtube'").fetchone()[0]
    con.execute("INSERT INTO social_post (id, account_id) VALUES ('youtube:example', %s)", (account,))
    edit(sources / "congress-legislators/legislators-social-media.yaml", lambda s: s[0]["social"].pop("youtube"))
    build.run(con, sources, ROSTER, today="2026-11-23")
    assert con.execute("SELECT count(*) FROM social_account WHERE id = %s", (account,)).fetchone()[0] == 1


def test_a_district_written_as_a_number_loads_like_text(con, tmp_path):
    sources = sources_copy(tmp_path)
    edit(sources / JANE_FILE, lambda p: p["roles"][0].update(district=29))
    second = built_twice(con, sources, lambda: None)
    assert con.execute("SELECT district FROM term WHERE person_id = %s", (JANE,)).fetchall() == [("29",)]
    assert dict(second["changed"]) == {}


def test_a_contact_no_source_gives_is_removed(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.execute("INSERT INTO contact (person_id, kind, value) VALUES ('S000001', 'phone', '202-555-0199')")
    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    assert con.execute("SELECT count(*) FROM contact WHERE value = '202-555-0199'").fetchone()[0] == 0


def test_two_roles_with_one_start_date_are_both_kept(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    ends = con.execute(
        "SELECT end_date FROM term WHERE person_id = %s ORDER BY end_date",
        ("ocd-person/55555555-5555-5555-5555-555555555555",),
    ).fetchall()
    assert [e[0] for e in ends] == ["2018-11-06", "2022-11-08"]


def run_cli(database_url, sources=SOURCES):
    return subprocess.run(
        [sys.executable, "scripts/build_db.py", "--sources", str(sources), "--congress-watch", str(ROSTER)],
        cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True,
    )


def test_build_script_keeps_rows_it_did_not_load(database_url):
    import psycopg

    first = run_cli(database_url)
    assert first.returncode == 0, first.stderr
    with psycopg.connect(database_url) as c:
        c.execute("INSERT INTO public_record.bill (id, identifier) VALUES ('us-119-hr-1', 'H.R. 1')")
        c.execute(
            "INSERT INTO editorial.stated_position (person_id, bill_id, position, source_url)"
            " VALUES ('S000001', 'us-119-hr-1', 'yea', 'https://www.senator.example/statement')"
        )

    second = run_cli(database_url)
    assert second.returncode == 0, second.stderr
    assert "changed rows: 0" in second.stdout
    assert "removed rows: 0" in second.stdout
    with psycopg.connect(database_url) as c:
        assert c.execute("SELECT count(*) FROM public_record.bill").fetchone()[0] == 1
        assert c.execute("SELECT count(*) FROM editorial.stated_position").fetchone()[0] == 1


def test_a_table_that_lost_more_than_one_percent_of_its_rows_is_named():
    from sbm_data.build import large_removals

    removed = {"term": 3, "contact": 1, "social_account": 1}
    remaining = {"term": 200, "contact": 500, "social_account": 99}
    assert large_removals(removed, remaining) == [("term", 3, 203)]


def test_build_script_names_a_table_that_lost_more_than_one_percent(database_url, tmp_path):
    sources = sources_copy(tmp_path)
    assert run_cli(database_url, sources).returncode == 0
    (sources / JANE_FILE).unlink()
    second = run_cli(database_url, sources)
    assert second.returncode == 0, second.stderr
    assert "large removal: term lost 1 of" in second.stdout


def test_build_script_fails_when_the_roster_file_is_missing(database_url):
    result = subprocess.run(
        [sys.executable, "scripts/build_db.py", "--sources", str(SOURCES), "--congress-watch", "no-such-file.json"],
        cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True,
    )
    assert result.returncode != 0
    assert "no-such-file.json" in result.stderr

