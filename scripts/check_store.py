#!/usr/bin/env python3
"""Open the store named by SBM_DATABASE_URL the way every job does, and exit non-zero when that fails.

usage: python3 scripts/check_store.py

The collectors' image runs this before the scheduler, so a store no job could open stops the container at start
instead of failing every job on the schedule. Opening it applies db/schema.sql when the file has changed."""
import os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import psycopg
from sbm_data import db

try:
    db.connect(os.environ["SBM_DATABASE_URL"]).close()
except psycopg.OperationalError as error:
    # The error is the server's own words; the address holds a credential and is never printed.
    sys.exit(f"The store named by SBM_DATABASE_URL could not be opened: {error}\n"
             "On Fly this must be the database's direct address: the pooled one refuses the search path the collectors set as they connect.")
print("store opened")
