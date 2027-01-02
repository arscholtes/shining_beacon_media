import hashlib
from collections import Counter
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "db" / "schema.sql"
SEARCH_PATH = "public_record,editorial"
TERM_KEY = ("person_id", "body_id", "office", "jurisdiction_id", "district", "start_date", "end_date")
CONTACT_KEY = ("person_id", "kind", "value", "note")
SOCIAL_KEY = ("person_id", "platform", "handle")
SEAT_KEY = ("committee_id", "person_id")

changed = Counter()  # rows written per table since the last clear()
removed = Counter()  # rows removed per table since the last clear(); each is counted in `changed` too


def connect(url, read_only=False):
    """Open the store at a Postgres URL, applying the schema file if it differs from the one last applied.

    With read_only, the session never writes: a store whose schema differs raises RuntimeError naming both checksums."""
    con = psycopg.connect(url, options=f"-c search_path={SEARCH_PATH}")
    if read_only:
        con.read_only = True
    schema = SCHEMA.read_text()
    digest = hashlib.sha256(schema.encode()).hexdigest()
    # Applying the schema locks every table it alters, so it must not happen on every connect.
    known = con.execute("SELECT to_regclass('public_record.schema_applied') IS NOT NULL").fetchone()[0]
    applied = con.execute("SELECT sha256 FROM schema_applied").fetchone() if known else None
    if applied != (digest,):
        if read_only:
            con.close()
            raise RuntimeError(f"the store's schema is {applied[0] if applied else 'not applied'} and this checkout's "
                               f"db/schema.sql is {digest}; a read-only connection applies nothing")
        con.execute("SELECT pg_advisory_xact_lock(hashtext('sbm schema'))")
        con.execute(schema)
        con.execute("INSERT INTO schema_applied (sha256) VALUES (%s) ON CONFLICT (only_row) DO UPDATE SET sha256 = EXCLUDED.sha256", (digest,))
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


def unread(con, table, key, read, scope, params=()):
    """Returns the key tuples of the rows of `table` within `scope` (an SQL condition) that are not among `read`."""
    columns = ", ".join(key)
    con.execute(f"CREATE TEMP TABLE read_keys AS SELECT {columns} FROM {table} WITH NO DATA")
    with con.cursor().copy(f"COPY read_keys ({columns}) FROM STDIN") as copy:
        for row in read:
            copy.write_row(row)
    rows = con.execute(f"SELECT {columns} FROM {table} WHERE {scope} EXCEPT SELECT {columns} FROM read_keys", params).fetchall()
    con.execute("DROP TABLE read_keys")
    return rows


def remove(con, table, key, rows):
    """Deletes the rows of `table` whose `key` columns hold these values. Returns how many it deleted."""
    gone = 0
    for row in rows:
        where = " AND ".join(f"{c} IS NULL" if v is None else f"{c} = %s" for c, v in zip(key, row))
        gone += con.execute(f"DELETE FROM {table} WHERE {where}", [v for v in row if v is not None]).rowcount
    if gone:
        changed[table] += gone
        removed[table] += gone
    return gone


def keep_only(con, source_id, terms, contacts, accounts, seats):
    """Removes what `source_id` wrote in earlier runs and did not read this time: terms (by id) with their Congresses,
    contacts, social accounts no stored post points at, and seats on its own committees. People are never removed."""
    stale = unread(con, "term", ("id",), [(i,) for i in terms], "source_id = %s", (source_id,))
    remove(con, "term_congress", ("term_id",), stale)
    remove(con, "term", ("id",), stale)
    remove(con, "contact", CONTACT_KEY, unread(con, "contact", CONTACT_KEY, contacts, "source_id = %s", (source_id,)))
    # A stored post is our record of what was said on an account, so the account stays with it.
    remove(con, "social_account", SOCIAL_KEY, unread(con, "social_account", SOCIAL_KEY, accounts,
                                                     "source_id = %s AND NOT EXISTS (SELECT 1 FROM social_post WHERE account_id = social_account.id)",
                                                     (source_id,)))
    remove(con, "committee_membership", SEAT_KEY, unread(con, "committee_membership", SEAT_KEY, seats,
                                                         "committee_id IN (SELECT id FROM committee WHERE source_id = %s)", (source_id,)))


def unlisted(con, source_id, people):
    """Returns how many people `source_id` wrote in earlier runs that it did not read this time."""
    return len(unread(con, "person", ("id",), [(p,) for p in people], "source_id = %s", (source_id,)))


STORED_JUDGMENTS = {"public_record.party_side": ("vote_event", "vote_position", "term")}  # a materialized view -> the tables it is worked out from


def refresh_judgments(con, changed):
    """Refreshes each stored judgment (a materialized view in db/schema.sql) worked out from a table that `changed` counts
    writes to, without blocking readers. Returns the views refreshed."""
    refreshed = []
    for view, tables in STORED_JUDGMENTS.items():
        if any(changed.get(table) for table in tables):
            con.execute(f"REFRESH MATERIALIZED VIEW CONCURRENTLY {view}")
            refreshed.append(view)
    return refreshed


def person_for(con, scheme, value):
    """Returns the id of the person an outside id belongs to, or None."""
    row = con.execute("SELECT person_id FROM person_identifier WHERE scheme = %s AND value = %s", (scheme, str(value))).fetchone()
    return row and row[0]


BILL_KINDS = {"hr", "s", "hjres", "sjres", "hconres", "sconres", "hres", "sres"}


def bill_named(congress, kind, number):
    """Returns our id for the bill a source names (e.g. 119, 'H.R.', '7254' gives 'us-119-hr-7254'), stored or not, or None when
    it names something else."""
    kind = "".join(c for c in (kind or "").lower() if c.isalpha())
    if kind not in BILL_KINDS or not number:
        return None
    return f"us-{congress}-{kind}-{number}"


def bill_for(con, congress, kind, number):
    """Returns the id of the stored bill a source names (e.g. 'H.R.', '7254'), or None when it names something else."""
    named = bill_named(congress, kind, number)
    row = named and con.execute("SELECT id FROM bill WHERE id = %s", (named,)).fetchone()
    return row and row[0]


def add_identifier(con, scheme, value, person_id, source_id):
    """Record that an outside id belongs to a person. An id already given to someone else is an error."""
    insert_missing(con, "person_identifier", {"scheme": scheme, "value": str(value), "person_id": person_id,
                                              "source_id": source_id}, ("scheme", "value"))
    owner = person_for(con, scheme, value)
    if owner != person_id:
        raise ValueError(f"{scheme} {value} belongs to {owner}, not {person_id}")


def add_source(con, sid, name, url, license_=None, citation=None):
    upsert(con, "source", {"id": sid, "name": name, "url": url, "license": license_, "citation": citation}, ("id",))
