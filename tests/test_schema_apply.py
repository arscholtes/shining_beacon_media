"""Applying db/schema.sql again: party_side, the one stored judgment, is rebuilt only when it is missing or its own rule
changed. A rebuild reads every member vote and locks the pages that read it, so no other edit to the file may cause one."""
import hashlib
import re

import pytest

from sbm_data import db

RULE = re.compile(r"CREATE MATERIALIZED VIEW public_record\.party_side AS\n(.*?);\n", re.S)
MARK = re.compile(r"'rule:([0-9a-f]{12})'")


def fingerprint(schema):
    """The first 12 hex digits of the hash of party_side's rule as the file writes it, whitespace aside."""
    return hashlib.sha256(" ".join(RULE.search(schema).group(1).split()).encode()).hexdigest()[:12]


def built(con):
    """Which party_side this is: Postgres gives a rebuilt view a new number."""
    return con.execute("SELECT 'public_record.party_side'::regclass::oid").fetchone()[0]


def marked(con):
    return con.execute("SELECT obj_description('public_record.party_side'::regclass, 'pg_class')").fetchone()[0]


def reapply(database_url, monkeypatch, tmp_path, schema):
    """Connect again with `schema` as the file, as a deploy with an edited db/schema.sql does."""
    edited = tmp_path / "schema.sql"
    edited.write_text(schema)
    monkeypatch.setattr(db, "SCHEMA", edited)
    return db.connect(database_url)


def test_the_file_records_the_fingerprint_of_the_rule_it_holds():
    schema = db.SCHEMA.read_text()
    assert set(MARK.findall(schema)) == {fingerprint(schema)}


def test_a_database_without_it_gets_it_built_and_marked(con):
    assert marked(con) == f"rule:{fingerprint(db.SCHEMA.read_text())}"


def test_an_edit_elsewhere_in_the_file_does_not_rebuild_it(con, database_url, monkeypatch, tmp_path):
    before = built(con)
    con.close()
    again = reapply(database_url, monkeypatch, tmp_path,
                    db.SCHEMA.read_text() + "\nCREATE INDEX IF NOT EXISTS ix_made_up ON public_record.bill(introduced);\n")
    assert again.execute("SELECT to_regclass('public_record.ix_made_up') IS NOT NULL").fetchone() == (True,)
    assert built(again) == before
    again.close()


def test_a_changed_rule_rebuilds_it(con, database_url, monkeypatch, tmp_path):
    before = built(con)
    con.close()
    schema = db.SCHEMA.read_text().replace("WHERE t.party IN ('Republican', 'Democrat')\n) cast_vote",
                                           "WHERE t.party IN ('Republican', 'Democrat', 'Made-up')\n) cast_vote")
    assert fingerprint(schema) != fingerprint(db.SCHEMA.read_text())
    again = reapply(database_url, monkeypatch, tmp_path, MARK.sub(f"'rule:{fingerprint(schema)}'", schema))
    assert built(again) != before and marked(again) == f"rule:{fingerprint(schema)}"
    again.close()


def test_one_built_before_fingerprints_is_kept_and_marked(con, database_url, monkeypatch, tmp_path):
    con.execute("COMMENT ON MATERIALIZED VIEW public_record.party_side IS NULL")
    con.commit()
    before = built(con)
    con.close()
    again = reapply(database_url, monkeypatch, tmp_path, db.SCHEMA.read_text() + "\n-- an edit\n")
    assert built(again) == before and marked(again) == f"rule:{fingerprint(db.SCHEMA.read_text())}"
    again.close()
