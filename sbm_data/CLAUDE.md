# sbm_data: the data package

Loads public sources into Postgres and holds the editorial workflow. The repo-wide rules
are in the root `CLAUDE.md`; these apply to this folder.

## db.py

- `connect(url)` sets the search path to `public_record,editorial,reader` and applies
  `db/schema.sql` only when its checksum differs from the one in `schema_applied`. Applying
  it locks every table it alters, so nothing else may apply the schema.
- Write through `upsert`, `insert_missing` and `upsert_term`. They count written rows in
  `db.changed`, which is how a run reports that it changed nothing.
- `upsert` updates only when a stored value differs from the incoming one. Keep that: a
  rewrite of an unchanged row would break "safe to run again".
- Table and column names in these helpers come from code, never from a source file or a
  person's input. Values always go in as parameters.

## fetch.py

- The only downloader. It asks the server whether our copy is current, keeps the raw file
  under `data/archive/<source>/<host>/<path>`, and writes one `fetch_log` row per request,
  including the ones that fail.
- It commits the open transaction so the log row survives a later failure. Call it before
  you start writing rows you would want rolled back, not in the middle.
- `redact` strips keys and tokens from anything logged. A new parameter name that carries a
  secret goes into `SECRET`.

## events.py

- The feed is built from the state of the store. An event type is one query in `DETECTORS`
  that selects `key, event_type, entity_type, entity_id, occurred_at`.
- The key is fixed for a real-world event, so finding it again inserts nothing. A key that
  can change between runs sends the same alert twice.
- A new event type also needs a row in `editorial.event_type` and a line in `SCHEMA.md`.

## editorial.py

- A proposal saves a copy of the page it cites and waits in `review_item`. Only `approve`,
  with a reviewer's name, creates a `stated_position`.
- Nothing here publishes on behalf of a tool or an agent. Do not add a path that approves
  without a named person.

## build.py

Runs the open-dataset loaders in a fixed order, because later ones look up rows earlier
ones wrote. A new loader goes in the order its lookups need.
