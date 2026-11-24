import os
import subprocess
import sys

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


def test_two_roles_with_one_start_date_are_both_kept(con):
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    ends = con.execute(
        "SELECT end_date FROM term WHERE person_id = %s ORDER BY end_date",
        ("ocd-person/55555555-5555-5555-5555-555555555555",),
    ).fetchall()
    assert [e[0] for e in ends] == ["2018-11-06", "2022-11-08"]


def run_cli(database_url):
    return subprocess.run(
        [sys.executable, "scripts/build_db.py", "--sources", str(SOURCES), "--congress-watch", str(ROSTER)],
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
    with psycopg.connect(database_url) as c:
        assert c.execute("SELECT count(*) FROM public_record.bill").fetchone()[0] == 1
        assert c.execute("SELECT count(*) FROM editorial.stated_position").fetchone()[0] == 1


def test_build_script_fails_when_the_roster_file_is_missing(database_url):
    result = subprocess.run(
        [sys.executable, "scripts/build_db.py", "--sources", str(SOURCES), "--congress-watch", "no-such-file.json"],
        cwd=ROOT, env={**os.environ, "SBM_DATABASE_URL": database_url}, capture_output=True, text=True,
    )
    assert result.returncode != 0
    assert "no-such-file.json" in result.stderr
