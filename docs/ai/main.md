# Shining Beacon Media Development Guidelines

The civic database and website behind shiningbeaconmedia.com: who holds every office we
cover, how they voted, what they said they would do, and the feed of events readers follow.

`CLAUDE.md` and `AGENTS.md` at the repo root are links to this file. Each part of the repo
has its own `CLAUDE.md` with the rules that apply only there; it is read when you work in
that folder.

## Be Curious

Read before you write. Find the nearest thing that already does the job (a loader, a view, a
test with fixtures) and follow it. When a source behaves in a way the code does not expect,
look at the raw file in `data/archive/` before changing a loader. If something here
disagrees with the code, the code is right: say so and fix this file.

## Quick Reference: Commands

The whole system runs in Docker; `docs/DEVELOPMENT.md` is the guide.

```bash
docker compose up --build                      # database, collectors and website
docker compose exec collector pytest           # Python tests
docker compose exec web npm test               # website unit tests
docker compose exec web sh -c 'npm run db:test && npm run test:db'   # website database tests
docker compose exec collector python3 scripts/collect.py floor
```

The same commands run on the Mac against a local Postgres:

```bash
# Tests (need Postgres 15+ and a database the tests may wipe)
createdb sbm_test
SBM_TEST_DATABASE_URL=postgresql:///sbm_test pytest
SBM_TEST_DATABASE_URL=postgresql:///sbm_test pytest tests/test_roll_calls.py -k senate

# Build the store from the open datasets (about a minute; safe to run again)
export SBM_DATABASE_URL=postgresql:///sbm_dev
scripts/fetch_sources.sh
python3 scripts/build_db.py --congress-watch ../congress-watch/data/members.json

# Collect one online source
python3 scripts/collect.py bills --congress 119
python3 scripts/collect.py votes --congress 119 --session 2
python3 scripts/collect.py floor

# Stated positions: propose, list, approve
SBM_EDITOR="your name" python3 scripts/positions.py list
```

There is no linter or formatter configured. Do not add one as part of other work.

## Tech Stack

- Python 3.12+, with two runtime packages: `pyyaml` and `psycopg` 3. Tests add `pytest`.
  A new dependency needs a stated reason; the standard library does the downloading and the XML.
- Postgres 15+, one database, three schemas: `public_record`, `editorial`, `reader`.
- Plain SQL through `psycopg`. No ORM on the Python side.
- The website is a Next.js app in `web/`, reading the same database. It is being built on
  its own branch; see `web/CLAUDE.md`.

## Architecture Principles

- **Three schemas by ownership.** `public_record` comes from public sources and can be
  loaded again. `editorial` is written by our own people and `reader` belongs to the web
  app; neither can be rebuilt, so no build, test helper or script may drop or rewrite them
  in a real database.
- **One owner per fact.** Each table has one writer, named in `SCHEMA.md`. The web app reads
  `public_record` and never writes it. The collectors never write `reader`.
- **Every run is safe to run again.** Loaders upsert by a natural key and rewrite only rows
  that changed. The build and the bill loader each have a test that a second run on
  unchanged sources writes nothing.
- **Judgments live in one place.** How far a bill has got, whether a chamber is sitting, and
  whether a member voted against what they said are SQL views. Nothing else works them out
  again, in Python or in the web app.
- **Nothing is published without a named reviewer.** What a tool or an agent proposes waits
  in `editorial.review_item` until a person approves it. Articles are the exception: one the
  checker passes may be posted at once, under the name in `SBM_EDITOR` (`SCHEMA.md`, an article).

### Reuse Before You Write

Search first. `sbm_data/db.py` holds the write helpers, `sbm_data/fetch.py` is the only
downloader, `tests/conftest.py` holds the fixtures. A second way to do any of these is
worse than extending the first.

### Scope & Consistency

One pull request is one intent. Something unrelated you notice gets named, not fixed.
Prefer adding to existing patterns over reshaping them.

## Code Style

- Module docstring first: one or two lines saying what the module holds and its source.
- Functions get a one-line docstring saying what they return. Private helpers start with `_`.
- Constants in capitals at the top of the module: `SOURCE`, key tuples, lookup tables.
- Comments say why, in the present tense. No change history, no ticket numbers.
- Lines run long in this codebase. Match the file you are in.

### Defensive Coding

Fail loud. A loader that meets something it does not understand raises an error naming it;
it does not skip silently. Do not guard against things that cannot
happen at the call site.

### Naming Conventions

| Thing | Form | Example |
|---|---|---|
| Bill id | `us-<congress>-<kind>-<number>` | `us-119-hr-1` |
| Roll call id | `us-<congress>-<session>-<chamber>-<number>` | `us-119-1-h-31` |
| Roll call id, Voteview's number (no session or chamber's number known, before 1989) | `us-<congress>-<chamber>-v<number>` | `us-95-h-v2` |
| Jurisdiction id | Open Civic Data division id | `ocd-division/country:us/state:in` |
| Event key | `<event type>:<entity id>` | `vote_result:us-119-1-h-31` |
| Source id | lower case with hyphens | `govinfo-billstatus` |

## Key Patterns

### Canonical Entry Points

| To do this | Use |
|---|---|
| Open the database | `sbm_data.db.connect(url)`; it applies `db/schema.sql` when the file changed |
| Write a row | `upsert`, `insert_missing`, `upsert_term` in `sbm_data/db.py` |
| Find a person by an outside id | `person_for(con, scheme, value)`; never assume `person.id` is a Bioguide id |
| Find a bill a source names | `bill_for(con, congress, kind, number)` |
| Download anything | `sbm_data.fetch.fetch(con, source_id, url, archive_dir)` |
| Record a source | `add_source(con, id, name, url, license_)` |
| Add to the site's feed | a query in `DETECTORS` in `sbm_data/events.py` |
| Propose, approve or correct | `sbm_data/editorial.py` |

### People and identifiers

`person.id` is ours and never changes. Every id an outside source uses is a row in
`person_identifier`. `add_identifier` raises when an id already belongs to someone else.

### Sample and real

Never attach a sample vote, flip or quote to a real person. Real data appears only where
the database holds it; otherwise show a placeholder. A portrait of an official is shown only
from a source whose terms allow it: linked, never downloaded or copied to our servers, and
with the credit its licence asks for (`public_record.portrait`). `person.image_url` stays empty.

### Stated positions

A "said" needs a public source link, our saved copy of that page, and a named reviewer.
`editorial.said_not_voted` is the only place a flip is decided; `SCHEMA.md` lists the six
conditions and `tests/test_positions.py` holds a test for each.

### Votes

Passing or failing is never worked out from totals. `vote_event.result` is the source's word.

## File Locations

```
SCHEMA.md               what each table is for and who owns it
db/schema.sql           the definition, applied on connect when its checksum changes
sbm_data/db.py          connection and write helpers
sbm_data/fetch.py       the one downloader
sbm_data/build.py       runs the open-dataset loaders in order
sbm_data/loaders/       one loader per source
sbm_data/events.py      the site's feed of events
sbm_data/editorial.py   review queue, stated positions, corrections
scripts/                command-line entry points
tests/                  pytest, against a real Postgres database
.claude/skills/total-scan/  /total-scan: every suite, a crawl, Chrome, the collectors' health, one report
docs/BUILD_BRIEF.md     the website: routes, components, look, build order
docs/COVERAGE.md        what data is loaded and what is next
data/                   raw sources, the download archive, build output (not committed)
```

## Testing Guidelines

Everything is built test first: Python, SQL views, scripts and the website alike. Any change
to what the code does starts with a test that fails for the reason you expect. Tests come
first, as two pushed commits: the failing tests, then the code that passes them. A test
that passes the first time it runs has not been shown to test anything; find out why before
going on. Tests run against a real Postgres database, never a stand-in. See `tests/CLAUDE.md`.

## Explainer Notes

Every Python and shell file in this repo has explainer notes: teaching comments marked `#~`
that say what each line does. They are written with the `toggleexplainer` skill, kept in
its store outside the repo, and never committed; a git filter and a pre-commit guard take
them out.

- Write the notes as you write the code, in one pass, not afterwards. `explainer.py` below
  is `python3 ~/.claude/skills/toggleexplainer/scripts/explainer.py`.
  - A new file: write it with its `#~` notes, then `explainer.py off FILE`. That stores the
    noted copy and leaves the plain file to commit.
  - An existing file: `explainer.py on FILE` lays its stored notes in. Change the code and
    its notes together, then `explainer.py off FILE`.
- A worktree has no filter or guard, so run `off` on every file you noted before `git add`.
- A file you add or change is not finished until its stored notes match its code. Check:
  `python3 ~/.claude/skills/toggleexplainer/scripts/progress.py .` reports 0 stale and
  0 without.
- Notes explain the code that is there. Reasons that belong to the code stay in ordinary
  comments and docstrings, which are committed.

## Documentation Routing

| Working on | Read first |
|---|---|
| A table, a view, or who may write what | `SCHEMA.md`, then `db/CLAUDE.md` |
| A loader or a new source | `sbm_data/loaders/CLAUDE.md`, `docs/COVERAGE.md` |
| Downloading, events, the review queue | `sbm_data/CLAUDE.md` |
| A command-line script or a scheduled job | `scripts/CLAUDE.md`, the README's schedule table |
| A test or a fixture | `tests/CLAUDE.md` |
| A screen, a component, colours or type | `docs/BUILD_BRIEF.md`, `web/CLAUDE.md`, the design canvas it links |

## How Work Moves

1. A written plan the owner approves, before any code or tests.
2. A branch and worktree under `.claude/worktrees/`, off `origin/main`.
3. Failing tests committed and pushed, then the code, committed and pushed. Each file is
   written with its explainer notes, which are stored and taken out before the commit.
4. A draft pull request. Ask before marking it ready, merging or deleting anything.

Commit subjects are a plain sentence saying what is now true, for example "Roll calls for a
session load from the House and Senate, one committed vote at a time".

## Avoid

- Dropping, truncating or rewriting `editorial` or `reader` in anything but the test database.
- Downloading from a source with anything other than `sbm_data/fetch.py`. The total scan's crawl
  (`sbm_data/site_crawl.py`) asks only this machine for our own pages; it is a check, not a download.
- Storing an outside id anywhere but `person_identifier`.
- Working out a bill's status, a flip, or a vote's result outside the views that decide them.
- A copy of an official's portrait on our servers, or one whose terms we have not checked.
- Street addresses, or a record of how a reader answered a poll.
- An API key in code, a log line, a test fixture or `fetch_log`. Keys live in `.env`.
- Changing `db/schema.sql` without `SCHEMA.md` in the same pull request.
- Party colours for votes. Yea, nay and not voting have their own colours.
