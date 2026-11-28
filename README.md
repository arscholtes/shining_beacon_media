# Shining Beacon Media — civic database

The data layer behind shiningbeaconmedia.com: every federal, state, territorial and local
office we cover, the people who hold (and held) them, and the tables the site needs for votes,
"said vs. voted", executive actions, courts, elections, our own content, and reader alerts.

Design canvas: https://claude.ai/artifact/62XmwwQSMLQFDmrTDRPVau

## What the build loads (Postgres; tables are described in `SCHEMA.md`)

| Area | Rows | Source |
|---|---|---|
| Jurisdictions — U.S., 50 states, DC, 5 territories, 3,142 counties, congressional + state legislative districts, 1,831 cities | 12,791 | kjhealy/fips-codes, congress-legislators, Open States |
| People — every member of Congress since 1789, presidents & VPs, state legislators (current + retired), governors & statewide officers, mayors, Supreme Court | 34,880 | congress-legislators, Open States, editorial |
| Terms of office (with which Congress each federal term spans) | 72,875 | same |
| **120th Congress** (seated Jan 3, 2027): 458 members-elect + holdovers → 525 members linked; the two special-election winners are linked with no term until the legislator files seat them | — | congress-watch `members.json` (uncalled races left empty) |
| Social media accounts we follow (X, Facebook, Instagram, YouTube, Bluesky, Mastodon) | 4,794 | congress-legislators, Open States |
| Committees / memberships (Congress + all state legislatures) | 3,029 / 36,892 | same |
| Federal structure — 15 departments, Supreme Court, 13 circuits, 94 district courts with states covered | — | editorial tables in `sbm_data/loaders/federal_structure.py` |
| Congresses 1–120 with start/end dates | 120 | computed |

Empty-but-ready tables: bills, roll calls, stated positions, social posts, executive actions,
rules, nominations, court cases, elections, campaign finance, our articles/episodes, wiki
entries, readers, follows, alert preferences, notifications. See `docs/COVERAGE.md`.

## Running it
`docker compose up --build` starts the database, the collectors and the website.
`docs/DEVELOPMENT.md` covers the daily commands and the PyCharm setup. The sections below
show the same commands run directly on a Mac.

## Rebuild
Needs Python 3.12+, Postgres 15+ and two packages: `pyyaml` and `psycopg`.

```bash
pip install -r requirements.txt
createdb sbm_dev
export SBM_DATABASE_URL=postgresql:///sbm_dev
scripts/fetch_sources.sh                    # clones/updates the open datasets into data/raw
python3 scripts/build_db.py --congress-watch ../congress-watch/data/members.json
```

The build takes about a minute. Running it again rewrites only rows whose source changed and
removes terms, contacts, accounts and committee seats a source no longer lists, then prints how
many of each. A person a source stops listing keeps their row (the one exception is a
member-elect placeholder the roster merges into the person it finds), and it never drops the database.

## Bills
```bash
python3 scripts/collect.py bills --congress 119     # eight zips from GovInfo, about 53 MB
```
The first run takes under a minute. A later run asks GovInfo only whether the zips changed.

## Roll calls
```bash
python3 scripts/collect.py votes --congress 119 --session 2   # one small file per vote, both chambers
```
A later run asks only for votes after the last one it holds.

## Floor status and the House week
```bash
python3 scripts/collect.py floor      # three small files: both chambers' sitting days, today's House actions, this week's House list
```

## Running on a schedule
These are the jobs to register, each safe to run again at any time. Run them from a checkout
that follows `main`, so a schedule only ever runs merged code.

| Every | Command | Why |
|---|---|---|
| day, 5:00 a.m. | `scripts/daily.sh` | pulls the open datasets, rebuilds, then loads the current Congress's bills. The store ends up holding what its sources say that morning |
| 5 minutes | `collect.py floor` | three requests that mostly answer "unchanged" |
| 5 minutes | `collect.py votes --only-if-in-session` | new roll calls while a chamber sits |
| hour | `collect.py votes` | always runs, so a wrong "not in session" cannot hide a vote |

`daily.sh` reads `SBM_DATABASE_URL`, and optionally `SBM_PYTHON` and `SBM_CONGRESS_WATCH`. Each run
writes its full output to `data/logs/daily-<date and time>.log`, and prints only what needs a
person: a failed step (with the end of the log), or a "large removal" line when the build removed
more than 1% of a table's rows. A scheduler that sends what a job prints therefore stays silent on
an ordinary morning.

## Stated positions
```bash
export SBM_EDITOR="your name"
python3 scripts/positions.py propose --person bioguide:S000148 --bill us-119-hr-1 --position nay \
    --stated-at 2025-02-01 --source-url https://... --quote "..."
python3 scripts/positions.py list
python3 scripts/positions.py approve 1
```
A proposal saves a copy of the page it cites and waits in the review queue. Only an approved
one becomes a stated position. `SCHEMA.md` lists the conditions under which the site may say a
member voted against what they said.

## Tests
```bash
pip install -r requirements-dev.txt
createdb sbm_test
SBM_TEST_DATABASE_URL=postgresql:///sbm_test pytest
```
The tests drop and recreate this repo's three schemas in the test database.

## Layout
```
SCHEMA.md                     what each table is for and who owns it
db/schema.sql                 the definition, applied on every connect
sbm_data/loaders/             one loader per source
  geo.py                      states, DC, territories (incl. historical), counties
  federal_structure.py        Congresses, chambers, departments, courts, justices
  territories.py              Guam, USVI, American Samoa, CNMI legislatures
  congress_legislators.py     Congress 1789–today, presidents, social, committees
  congress_watch.py           120th Congress members-elect
  openstates_people.py        states + DC + PR legislators, executives, mayors
sbm_data/build.py             runs every loader in order
sbm_data/fetch.py             the one downloader: asks only for what changed, keeps the raw file, logs the request
  govinfo_bills.py            federal bills, actions, cosponsors (GovInfo bulk files)
  roll_calls.py               House and Senate roll calls, one file per vote
  floor.py                    sitting days, House floor actions, House weekly schedule
sbm_data/events.py            the site's feed of events, each recorded once
scripts/collect.py            fetch and load one online source
sbm_data/editorial.py         review queue, stated positions, corrections
scripts/positions.py          enter and review stated positions
scripts/build_db.py, scripts/fetch_sources.sh
```

No photos are stored. `person.image_url` is left empty on purpose.

## The website

`web/` is a Next.js app that reads the same database. It owns the `reader` schema and only
reads the rest. So far it has sign-in by emailed link, a four-step start (address, your
representatives, alerts, shows) and a page listing what you follow.

```
cd web
cp .env.example .env.local
npm install
npm run db:migrate     # creates the reader tables in the database DATABASE_URL names
npm run dev            # http://localhost:3210
```

With `MAIL_DELIVERY=console` the sign-in link is printed in the terminal running `npm run dev`
instead of being emailed. No mail provider is set up, so that is the only way to sign in today.

Tests: `npm test` (no database), `npm run db:test` once to create the test database, then
`npm run test:db`, and `npm run typecheck`.
