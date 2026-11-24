import sqlite3
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "db" / "schema.sql"


def connect(path):
    con = sqlite3.connect(path)
    con.execute("PRAGMA foreign_keys = ON")
    con.executescript(SCHEMA.read_text())
    return con


def add_source(con, sid, name, url, license_=None):
    con.execute(
        "INSERT OR REPLACE INTO source VALUES (?,?,?,?,?)",
        (sid, name, url, license_, datetime.now(timezone.utc).isoformat(timespec="seconds")),
    )


def upsert(con, table, row):
    cols = ",".join(row)
    q = ",".join("?" * len(row))
    con.execute(f"INSERT OR REPLACE INTO {table} ({cols}) VALUES ({q})", list(row.values()))
