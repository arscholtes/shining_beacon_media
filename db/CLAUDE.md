# db: the schema

`schema.sql` is the whole definition of the database. `SCHEMA.md` at the repo root says
what each table is for and who owns it. Change both in the same pull request.

## How it is applied

There are no migration files. `sbm_data.db.connect` runs this whole file whenever its
checksum differs from the one last applied, against a database that already holds data.
So every statement must be safe to run again:

- `CREATE SCHEMA IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`.
- `CREATE OR REPLACE VIEW` for views.
- A new column on an existing table is `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, placed
  after the table's `CREATE`. Editing the `CREATE TABLE` alone changes nothing in a database
  that already has the table.

## Rules

- Once another app reads a table, that table only gains columns: no renames and no drops.
  `SCHEMA.md` names the reader in its "read by" column. Treat the tables the web app reads
  this way from the day it lands.
- Every table is written with its schema name: `public_record.`, `editorial.` or `reader.`.
- `public_record` must stay rebuildable from its sources. Anything a person wrote belongs
  in `editorial`; anything about a reader belongs in `reader`.
- A natural key gets a unique index, because the loaders upsert on it.
- A judgment (status, kind, flip, in session) is a view, with a comment above it saying in
  plain words how it decides. Change the rule there and nowhere else.
- A judgment too slow to work out per request is a materialized view (`party_side`), listed in
  `STORED_JUDGMENTS` in `sbm_data/db.py` with the tables it reads. It is dropped and made again
  only when it is missing or its rule changed: the file keeps a fingerprint of the rule beside it
  (`'rule:…'`, the view's comment), and `tests/test_schema_apply.py` fails until the fingerprint
  matches the rule as written. Change the rule, run that test, and paste in the fingerprint it
  expects; that deploy rebuilds the view and locks its readers while it does. Any other edit to
  the file leaves the stored view alone. A load that writes one of those tables refreshes it with
  `db.refresh_judgments`.
- `reader` holds the least we can: districts and never street addresses, and no record of
  how a reader answered a poll.
- Name no person in a table, column or comment.

## Before changing a view that decides something

`editorial.said_not_voted`, `public_record.bill_status`, `public_record.vote_event_kind`,
`public_record.party_line_vote` (and `votes_with_party`, which counts its rows),
`public_record.vote_participation` and `public_record.member_service` each have tests that
state their rule (`tests/test_positions.py`, `tests/test_views.py`). Write the failing test
for the new rule first.
