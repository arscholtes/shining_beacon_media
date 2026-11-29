# Loaders: one per source

Each module loads one public source into `public_record`.

## Shape of a loader

- A module docstring naming what it loads, where from, and the licence.
- `SOURCE`, the source's id, registered with `add_source`.
- `load(con, ...)`, returning what it loaded. Loaders that go online take `archive_dir` and
  the source's base URL as a parameter with the real address as its default, so a test can
  point it at a local server.
- One private function per record kind (`_bill`, `_house_vote`, `_senate_days`).

`territories.py` is the smallest example. `govinfo_bills.py` is the model for an online source.

## Rules

- Write only `public_record`, and only the tables `SCHEMA.md` lists for this loader.
- Upsert by the natural key in `SCHEMA.md`, so a second run on the same input writes nothing.
  A new loader gets a test that says so, as `tests/test_build.py` and
  `tests/test_govinfo_bills.py` do.
- Download only through `sbm_data.fetch.fetch`. Skip a file that `is_loaded` says has been
  read, and call `mark_loaded` once its rows are stored.
- Store what the source says, in the source's words: a vote position is `Yea`, `Aye`, `Nay`
  or `No` as published, and `vote_event.result` is the source's field. Deciding what those
  mean belongs to a view.
- Look people up with `person_for` and bills with `bill_for`. When a source names a person
  we do not hold, raise an error that names them, as `govinfo_bills` does.
  Do not invent a row for them. A vote is the one exception to raising: it keeps a voter we hold no
  person for in `vote_listed_voter` as the file lists them, so the vote stays whole.
- Keep what the source published. When a file disagrees with itself (totals against member rows),
  keep both: the rows' counts in the totals columns, the file's totals in `vote_event.stated_totals`.
  When it says its own data is unavailable, keep the vote with its words in `source_note`. Never fill
  a gap by working something out.
- Dates are ISO text as the source gives them. Floor times are Eastern, as published.
- `fetch` commits. Do every download before the writes that must be one transaction, as
  `govinfo_bills.load` does. `roll_calls` commits one vote at a time so a rerun resumes
  after the last vote stored.
- Be polite to the source: a delay between requests where there are many, and no request
  for a file the server says has not changed.

## Adding a source

1. Check the source's terms and licence, and link them in the module docstring.
2. Add the tables or columns to `db/schema.sql` and `SCHEMA.md`.
3. Save a small real sample under `tests/fixtures/`, with any key removed.
4. Write the failing tests, then the loader.
5. Wire it into `sbm_data/build.py` (open datasets) or `scripts/collect.py` (online sources).
6. Move its row in `docs/COVERAGE.md` from "next" to "filled", and add its command to the README.
