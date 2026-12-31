# tests

pytest, against a real Postgres database.

```bash
createdb sbm_test
SBM_TEST_DATABASE_URL=postgresql:///sbm_test pytest
```

The `database_url` fixture drops `public_record`, `editorial` and `reader` in that
database before each test. Never point `SBM_TEST_DATABASE_URL` at a database anyone uses.

## Tests come first

Two commits, each pushed: the failing tests, then the code. Run the new tests and watch
them fail for the reason you expect before writing the code. Subjects follow the history:
"Tests describe roll calls for both chambers", then what is now true.

## Fixtures (`conftest.py`)

- `con`: a connection to an empty database with the schema applied.
- `web`: a local web server. Returns the folder it serves and its base URL. Put fixture
  files in the folder and pass the URL to the loader, so no test touches the internet.
- `refuse`: a dict of paths the `web` server refuses: `refuse["/floor.json"] = 403` answers
  with that status, and `None` closes the connection unanswered, as a timeout looks. A list,
  `refuse["/Votes/20253"] = [400]`, answers each status in turn and then serves the file.
- `SOURCES`, `SOURCES_2027`, `ROSTER`, `FIXTURES`: paths to the sample data. `sources-2027`
  is the day after the 120th Congress convenes.

## Rules

- No test makes a real network request.
- Fixture files are small real samples of what the source publishes, trimmed, with any key
  removed. Do not hand-write a file in a shape the source never sends.
- No stand-in for the database. The rules being tested live in SQL: keys, views, upserts.
- A new loader gets a test that a second run writes nothing. `test_build.py` and
  `test_govinfo_bills.py` show the form.
- A rule stated in `SCHEMA.md` has a test that states it too. Add both together.
- Test names say what is true, in plain words. No ticket numbers.
- Never attach an invented vote, quote or flip to a real person's name in a fixture you
  write. Use what the source file holds, or an obviously made-up person.
