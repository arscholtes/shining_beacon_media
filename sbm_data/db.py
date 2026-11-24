from collections import Counter
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "db" / "schema.sql"
SEARCH_PATH = "public_record,editorial,reader"
TERM_KEY = ("person_id", "body_id", "office", "jurisdiction_id", "district", "start_date", "end_date")

changed = Counter()  # rows written per table since the last clear()


def connect(url):
    """Open the store at a Postgres URL and apply its schema."""
    con = psycopg.connect(url, options=f"-c search_path={SEARCH_PATH}")
    con.execute(SCHEMA.read_text())
    con.commit()
    return con


def _write(con, table, sql, row):
    written = con.execute(sql, list(row.values())).rowcount
    if written:
        changed[table] += written
    return written


def _insert(table, row, key):
    return (f"INSERT INTO {table} ({', '.join(row)}) VALUES ({', '.join(['%s'] * len(row))})"
            f" ON CONFLICT ({', '.join(key)}) ")


def upsert(con, table, row, key):
    """Insert row, or update the stored row when it differs. Returns rows written (0 or 1)."""
    rest = [c for c in row if c not in key]
    if not rest:
        return insert_missing(con, table, row, key)
    sets = ", ".join(f"{c} = EXCLUDED.{c}" for c in rest)
    stored = ", ".join(f"{table}.{c}" for c in rest)
    incoming = ", ".join(f"EXCLUDED.{c}" for c in rest)
    sql = _insert(table, row, key) + f"DO UPDATE SET {sets} WHERE ({stored}) IS DISTINCT FROM ({incoming})"
    return _write(con, table, sql, row)


def insert_missing(con, table, row, key):
    """Insert row unless a row with the same key exists. Returns rows written (0 or 1)."""
    return _write(con, table, _insert(table, row, key) + "DO NOTHING", row)


def upsert_term(con, row):
    """Upsert a term by its natural key. Returns the term's id."""
    upsert(con, "term", row, TERM_KEY)
    match = " AND ".join(f"{k} IS NOT DISTINCT FROM %s" for k in TERM_KEY[1:])
    return con.execute(f"SELECT id FROM term WHERE person_id = %s AND {match}",
                       [row.get(k) for k in TERM_KEY]).fetchone()[0]


def person_for(con, scheme, value):
    """Returns the id of the person an outside id belongs to, or None."""
    row = con.execute("SELECT person_id FROM person_identifier WHERE scheme = %s AND value = %s", (scheme, str(value))).fetchone()
    return row and row[0]


def add_identifier(con, scheme, value, person_id, source_id):
    """Record that an outside id belongs to a person. An id already given to someone else is an error."""
    insert_missing(con, "person_identifier", {"scheme": scheme, "value": str(value), "person_id": person_id,
                                              "source_id": source_id}, ("scheme", "value"))
    owner = person_for(con, scheme, value)
    if owner != person_id:
        raise ValueError(f"{scheme} {value} belongs to {owner}, not {person_id}")


def add_source(con, sid, name, url, license_=None):
    upsert(con, "source", {"id": sid, "name": name, "url": url, "license": license_}, ("id",))
