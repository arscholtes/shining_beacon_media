"""Tests of the total scan's read-only queries: each one runs against a built store and returns the columns the skill reads."""
import re

from conftest import ROOT, ROSTER, SOURCES

SKILL = ROOT / ".claude" / "skills" / "total-scan"


def queries(name):
    """The named queries in one of the skill's .sql files: {name: sql}."""
    text = (SKILL / name).read_text()
    parts = re.split(r"^-- name: (.+)$", text, flags=re.M)
    return {parts[i].strip(): parts[i + 1].strip() for i in range(1, len(parts), 2)}


def built(con):
    """The store built from the sample sources."""
    from sbm_data import build

    build.run(con, SOURCES, ROSTER, today="2026-11-23")
    con.commit()
    return con


def test_the_example_pages_are_paths_on_our_site_one_kind_per_row(con):
    rows = con_rows = built(con).execute(queries("examples.sql")["examples"]).fetchall()

    assert rows, "the sample store holds members, so some examples come back"
    assert all(kind and path.startswith("/") for kind, path in con_rows)
    assert len({kind for kind, _ in rows}) == len(rows)


def test_every_health_query_runs_and_names_its_columns(con):
    built(con)
    found = queries("health.sql")

    assert len(found) >= 5
    for name, sql in found.items():
        cursor = con.execute(sql)
        assert cursor.description, f"{name} returns no columns"
        cursor.fetchall()
