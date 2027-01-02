# Shining Beacon Media — civic database

> [!IMPORTANT]
> **Election night: read [`docs/ELECTION_NIGHT.md`](docs/ELECTION_NIGHT.md) first.**
> Prod is updated only late at night, and never from noon Eastern on election day until noon
> the next day. The runbook lists what to scale up, in what order, what each step costs and how
> to undo it. Nothing in it runs until the site's owner says go.

The data layer behind shiningbeaconmedia.com: every federal, state, territorial and local
office we cover, the people who hold (and held) them, and the tables the site needs for votes,
"said vs. voted", executive actions, courts, elections, our own content, and reader alerts.

Design canvas: https://claude.ai/artifact/62XmwwQSMLQFDmrTDRPVau

## What runs where

[![What runs where: the collectors, the store and the website on Fly today, and the desk and the live studio, which are planned](https://raw.githubusercontent.com/arscholtes/shining_beacon_media/main/docs/system-map.svg)](docs/system-map.svg)

The picture is [`docs/system-map.svg`](docs/system-map.svg). The other repos in the system show this same file, so a change here changes it everywhere.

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
The Senate's menu can list a vote before its file is published; senate.gov then serves its "Roll Call Vote
Unavailable" page. Such a vote is skipped, named in the run's `senate_waiting`, and asked for again next run. One
still unpublished a day after we first asked fails the run, naming it.
A request a chamber refuses (403, 429) or does not answer ends only that chamber's part of the run, with every vote
before it kept; the run's `refused` says why, and the next run asks again. See "When a job fails" below.

## History: past Congresses
```bash
python3 scripts/collect.py history --minutes 50     # one slice: the newest finished Congress down to the 1st, stopping after 50 minutes
python3 scripts/collect.py history --status         # what is held per Congress, and any part that failed
```
The same bill and roll-call loaders the daily and hourly jobs use, run over past Congresses, then
Voteview's files for the roll calls before the chambers' own files name their voters. The
scheduler runs a slice once a night at 1:10 a.m. Eastern, with a second try at 2:10 when that run
failed, and no model involved (`crontab`). Each slice starts again from the newest finished Congress, passes
quickly over what is already held (the servers answer "unchanged"), and goes on where the last one
stopped. A House or Senate session already loaded is not asked again once a week has passed since
it ended (`RECHECK` in `sbm_data/history.py`): a held roll call does not change. GovInfo's and
Voteview's files are still asked, because they revise past Congresses.

```mermaid
flowchart LR
  subgraph sources["Public sources"]
    G["GovInfo bill status<br/>108th–118th Congress, 2003–2024<br/>eight zips per Congress"]
    H["Clerk of the House roll calls<br/>2003–2024<br/>voters named by Bioguide id<br/>past roll call 999: each vote's page"]
    S["Senate roll calls<br/>101st–118th Congress, 1989–2024<br/>voters named by Senate id"]
    V["Voteview<br/>House 1789–2002, Senate 1789–1988<br/>voters named by ICPSR id<br/>no licence stated; cited"]
  end
  R["collect.py history<br/>one slice a night, 50 minutes each<br/>newest Congress first<br/>a Congress's bills before its roll calls"]
  F["sbm_data/fetch.py<br/>asks whether each file changed<br/>keeps the raw file, logs the request"]
  L["govinfo_bills, roll_calls, voteview<br/>a Congress's own files first,<br/>then Voteview's"]
  P["congress-legislators<br/>Bioguide, Senate and ICPSR ids for<br/>every member since 1789"]
  A[("data/archive<br/>every raw file")]
  DB[("public_record<br/>bill, bill_action, bill_cosponsor<br/>vote_event, vote_position")]
  J["data/logs/history.json<br/>parts done and parts failing"]
  E["events.detect<br/>feed events dated when they happened"]
  X["Not loaded by this<br/>bills before 2003: need a congress.gov key"]
  R --> F
  G --> F
  H --> F
  S --> F
  V --> F
  F --> A
  F --> L
  P -. "voters and sponsors matched by id, never by name" .-> L
  L --> DB
  R --> J
  DB --> E
  classDef gap stroke-dasharray: 5 5
  class X gap
```

| Data | From | Through | How voters and sponsors are matched |
|---|---|---|---|
| Bills, actions, cosponsors | 108th Congress, 2003 | 118th, 2024 | Bioguide id |
| Senate roll calls | 101st Congress, 1989 | 118th, 2024 | Senate (`lis`) id |
| House roll calls | 108th Congress, 2003 | 118th, 2024 | Bioguide id |
| House roll calls, from Voteview | 1st Congress, 1789 | 107th, 2002 | ICPSR id, or Voteview's Bioguide id |
| Senate roll calls, from Voteview | 1st Congress, 1789 | 100th, 1988 | the same |

**Why the House's own files start in 2003.** The Clerk's vote files for 1990 to 2002 name each
voter by surname, party and state only; from 2003 they carry the member's Bioguide id. Matching
people by name is how two different people once became one row, so the House before 2003, and the
Senate before its files start in 1989, come from Voteview.

**Voteview** ([data](https://voteview.com/data), [roll-call columns](https://voteview.com/articles/data_help_rollcalls),
[vote codes](https://voteview.com/articles/data_help_votes)) publishes, per Congress and chamber, the
members, the roll calls and every member's vote, naming each voter by ICPSR id. It states no licence
and asks to be cited as: Lewis, Jeffrey B., Keith Poole, Howard Rosenthal, Adam Boche, Aaron Rudkin,
and Luke Sonnet (2026). Voteview: Congressional Roll-Call Votes Database. https://voteview.com/

- **Voters** are matched by the ICPSR id congress-legislators gives us, or else by the Bioguide id
  Voteview gives beside it. A part fails, before anything is written, if the two ids lead to different
  people or neither finds anyone.
- **Before 1989** a vote has a date, Voteview's description from historical sources (stored as the
  motion) and Voteview's own number, so its id is `us-<congress>-<h|s>-v<number>`. It has no
  question, session or result: the result is left empty, never worked out from the totals.
- **From 1989** Voteview has the Clerk's roll number, the session and the official result, so the
  House's 1989–2002 votes get the usual id. Voteview leaves out quorum calls and vacated votes, so
  those years have none.
- **Totals** are counted from the member rows we store, and the vote's source is Voteview, so the
  site never presents them as the chamber's tally. Voteview's own yea and nay counts equal those
  rows for all but 403 of the 84,105 roll calls first loaded, every one in the 103rd House
  (1993–94), whose rules let the delegates vote on amendments; there Voteview's counts are kept in
  `stated_totals` beside ours.
- **Paired and announced** votes keep Voteview's words (Paired Yea, Announced Nay and so on), and
  the totals count them as not voting, as the chambers' tallies did.
- **A voter neither id finds** (Voteview's "POE, Washington" in the 29th House and "CHAMBERS,
  George O." in the 87th) is kept in `vote_listed_voter` as Voteview lists them.
- **An election for Speaker** is coded yea and nay; Voteview's description says which candidate each
  stands for.

**House roll calls past 999.** The Clerk serves no vote file numbered past 999:
[its own page for 2007's roll call 1000](https://clerk.house.gov/Votes/20071000) links to
`evs/2007/roll1000.xml`, which answers 404. 2007 is the only year since 2003 with more than 999
House roll calls (1,186). For a roll call past 999 whose file is missing, the loader reads that
vote's page on the Clerk's site instead. The page names every member by Bioguide id and gives the
same question, description, vote type, result, time and totals as the file. A page with no vote
on it ("Roll Call Vote not found.") ends the session. Checked on Nov. 28, 2026: read from their
pages, four votes that also have files (2007's 900, 998 and 999, and 2008's first) gave the same
fields and the same member votes as their files.

**What was checked before the load (Nov. 27, 2026).** One House file per year from 1990 to 2005,
and the Senate's 1989 vote list and first vote, fetched through `fetch.py`. The House files have
Bioguide ids from 2003 on. The Senate publishes 1989 as XML. Every member seated since 1989 has the
id their chamber's files use (members-elect aside), and every voter in the 1989 Senate file and a
2003 House file matched a person.

**The pilot (Nov. 27, 2026).** Two Congresses loaded into the dev store before scheduling the
rest: the 110th (2007–2008) and the 101st's Senate (1989–1990).

| Measured | Result |
|---|---|
| Bills of the 110th | 14,038 bills, 88,964 actions, 197,722 cosponsor rows; eight zips (50 MB) downloaded and loaded in about 45 seconds |
| Roll calls | 2,984 with 861,700 member votes: House 999 + 690, Senate 442 + 215 (110th) and 312 + 326 (101st) |
| Pace | one request every 1.34 seconds on average (a one-second pause between requests), 66 minutes for the roll calls |
| A second slice over the same Congress | 47 seconds, nearly all of it the 35 Senate votes left: GovInfo answered "unchanged" for all eight zips, and each finished part cost one request |
| Failed on the first pass | "110-1 House": the 404 at roll call 1000 above. "110-1 Senate": one 403 at vote 408, after 407 good requests; the Senate served all 856 requests after it, the same file loaded when asked again 34 minutes later, and the next slice loaded the 35 votes left |

Estimated, not measured: the rest is about 23,000 roll calls (the plan's figures from published
yearly counts, less the House years not loaded) at the same pace, about 9 hours.

**How a run fails.** A file the server says is not there (an HTTP 4xx other than 429), or that
the loaders cannot read, fails only its part (a Congress's bills, or one chamber's votes for one
session): the error is recorded in `data/logs/history.json` and the run goes on. Every slice tries
the failed parts again, so a part stays failed only until it loads: the pilot's Senate 403 cleared
on the next slice. A run ends with an error status only when a part fails that was not already
failing with the same error, so a failed run in the scheduler always means something new; a part
that keeps failing is printed by every run and listed by `--status`. A request the source refuses
(a 429, or a 403 from the Senate's vote files) or does not answer fails its part with a fixed line,
such as "no answer from voteview.com", and is never counted as new; only a source that has refused or
ignored every request for more than a day stops the run. A server error (5xx) stops the run; the
next slice tries again.

**Pace, and who we say we are.** The loaders wait one second between requests to the Clerk and
five between requests to the Senate's vote files. On Nov. 29, 2026 the Senate's vote files began
refusing the collector (403) after about 1,600 requests an hour, while its home page still
answered; five seconds is about 720 an hour. Every request's User-Agent is
`civic-data-collector/0.1 (+https://shiningbeaconmedia.com)`, so a site's staff can see who is
asking and reach the project.

## Floor status and the House week
```bash
python3 scripts/collect.py floor      # three small files: both chambers' sitting days, today's House actions, this week's House list
```

## Armed conflicts (UCDP)
```bash
python3 scripts/collect.py ucdp       # UCDP's downloads page, then whichever of its files changed: about 17 MB the first time
```
The run reads UCDP's downloads page, then the UCDP/PRIO Armed Conflict Dataset and the Dyadic Dataset (one zip each,
about 50 KB, renewed once a year) and this year's Candidate Events files (one per month, and one covering January to
September). A file UCDP has not changed answers "not modified". Each dataset's citation comes from its "Please cite"
box on that page and is kept with the source, so a new release's citation replaces the old. UCDP revises events in
later releases; the newest release's copy is kept. Each state on a side gets its code and the name of its flag file in
`web/public/flags/` (from flag-icons 7.10.0, MIT, its licence beside them). A state UCDP's files do not yet settle has
neither until a later release does; a code the flag table in `sbm_data/loaders/ucdp.py` does not hold stops the run.

## Portraits
```bash
python3 scripts/collect.py official   # titles of U.S. government notices, from six RSS feeds
python3 scripts/collect.py portraits  # official photos from unitedstates/images, then Commons images found through Wikidata
```
Portraits are linked from where their sources serve them, never downloaded: the run reads the photo project's
file list from GitHub, asks Wikidata once for every Bioguide id with an image, then asks the Commons API for each
file's licence and author, 20 files a request with a second between. A president or justice with no Bioguide id gets
the image of the Wikidata item holding the same office from the same start day; a person two items match stops the run. A Commons file with no licence is never
shown and goes to the review queue. The result counts the Bioguide ids Wikidata gives an image for that the store
holds no one for (the Continental Congress, which our roster does not cover).

## Running on a schedule
These are the jobs to register, each safe to run again at any time. Run them from a checkout
that follows `main`, so a schedule only ever runs merged code.

The six data jobs (every row but the Monday reminder) are also in the `crontab` file, which the production image's
scheduler reads. There each one runs as `python3 scripts/run_job.py <job>`: a run that finds the last one still going
leaves the work to it, the two vote jobs never run at once, and every run is a row in `job_run`, succeeded or failed.
A vote job that exits cleanly but missed a vote is recorded as failed, with what it missed: its check compares the roll
calls the House floor summary named, and the Senate's own list of votes, with what is stored (`sbm_data/checks.py`).
A floor run fails the same way while the House sits and its floor file has not answered for 15 minutes, and an official
run while it no longer asks an office that has refused us for a day. The offices in `official.SET_ASIDE` (the State
Department and the U.S. Embassy Havana, which turn the collectors away) are left out of every run and of that check. One
comes back once `collect.py official --again <source>` shows it answers and it is taken out of that set.
With `SBM_HEALTHCHECKS_URL` set (healthchecks.io's ping address and the project's ping key, a secret), every run tells
healthchecks.io when it starts and how it ended, under the job's name with `SBM_HEALTHCHECKS_PREFIX` before it. The
first ping makes the check; its cron schedule and time zone are then set once on healthchecks.io to match `crontab`, so a
run that fails, or never comes, is an alert. A ping healthchecks.io does not take never stops a job: the run says so in
its output and carries on.
A morning job that finds yesterday's still running fails instead. `sbm_data/jobs.py` names each job's command.
The nightly, morning and weekly jobs (history, daily, portraits, ucdp) get one second try, the `--again` lines in
`crontab`: 30 minutes later, or for history once its 50 minutes are up. A second try runs only when the job's last run
failed. A failed first try tells healthchecks.io only that it started, so one blip that the second try clears sends no
alert; a failed second try sends one, with what both tries printed.

| Every | Command | Why |
|---|---|---|
| day, 5:00 a.m. | `scripts/daily.sh` | pulls the open datasets, rebuilds, loads the current Congress's bills, then records every event the store shows. The store ends up holding what its sources say that morning. Other runs look for events only in the tables they wrote |
| 5 minutes | `collect.py floor` | four requests that mostly answer "unchanged": the House's day and week, the Senate's session days, and its Press Gallery's floor log |
| 5 minutes | `collect.py votes --only-if-in-session` | new roll calls while a chamber sits |
| 15 minutes | `collect.py official` | a request for each office's U.S. government notices, none for an office set aside or one that has refused us for a day; a topic that watches for a word lists the ones that hold it |
| hour | `collect.py votes` | always runs, so a wrong "not in session" cannot hide a vote |
| week, Monday 9:00 a.m. | `positions.py waiting` | sent to Telegram, and only when a note on an odd part of the record has waited more than a week |
| week, Monday 7:00 a.m. | `collect.py ucdp` | UCDP publishes its candidate events monthly on no fixed day; six requests that mostly answer "unchanged" |
| week | `collect.py portraits` | about 545 requests over 15 minutes; a file renamed, deleted or relicensed on Commons is caught within a week |
| night, 1:10 a.m., until done | `collect.py history --minutes 50` | past Congresses, a slice at a time (see History above). Once a night, because a slice keeps the database busy for most of its 50 minutes, and every page and job waits behind it. Remove the job when `--status` shows every part done, or failing for a reason the README explains |

**When a job fails.** A source that refuses a request (403 or 429) or does not answer it ends only its own part of
the run: the run prints it under `refused`, keeps what it stored, and exits cleanly, and the next run asks again.
senate.gov refuses in bursts and voteview.com times out now and then; both have always caught up within the hour.
A job fails only when a source has refused or ignored every request for longer than its limit: three hours for
`votes` and `floor`, a day for `history`. The time runs from the first refused or unanswered request after the
source last answered, so hours with no request at all do not count. Any other error still fails the run at once.

`daily.sh` reads `SBM_DATABASE_URL`, and optionally `SBM_PYTHON` and `SBM_CONGRESS_WATCH`. Each run
writes its full output to `data/logs/daily-<date and time>.log`, and prints only what needs a
person: a failed step (with the end of the log), or a "large removal" line when the build removed
more than 1% of a table's rows. A scheduler that sends what a job prints therefore stays silent on
an ordinary morning.

Three more things the other jobs need from whatever registers them:

- **Only the morning job moves the checkout to the latest `main`.** The others run what it left,
  so code never changes under a job that runs every five minutes.
- **The two vote jobs share one lock.** On the hour they can start together and would load the
  same roll calls at once. A run that finds the lock taken leaves the work to the run holding it.
- **`collect.py` prints a summary on every run** (rows changed, new events). Send that to a log,
  such as `data/logs/floor-<date>.log`, and pass on only a failed run with the end of its log, as
  `daily.sh` does, or a five-minute job messages a person 288 times a day.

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

The same queue holds a note for each odd part of the record, which the loaders keep as published:
a voter we hold no person for, totals that disagree with the member rows, a source's own note that
its data is unavailable. Every `collect.py` run adds new ones. Each stays open until a person closes it:
```bash
SBM_EDITOR="your name" python3 scripts/positions.py list
SBM_EDITOR="your name" python3 scripts/positions.py resolve 7 --note "kept as published; reported to the Clerk"
```
`positions.py waiting` lists the notes pending more than a week, by kind, and prints nothing when there are none.
A weekly job sends its output to Telegram, so a note that nobody closes comes back as a reminder.

## Tests
```bash
pip install -r requirements-dev.txt
createdb sbm_test
SBM_TEST_DATABASE_URL=postgresql:///sbm_test pytest
```
The tests drop and recreate this repo's three schemas in the test database.

## Total scan
`/total-scan` in Claude Code checks everything at once and writes one report you can mark up, in
`~/Developer/planning_docs/total-scans/<date>/`. It runs every test suite and the production build. It crawls the
site from `scripts/crawl_site.py`, drives every control and the reader flows in Chrome, and reads the collectors'
health without running them. `/total-scan watch` lets you watch it happen. It reports only; fixes are planned
from the report. The steps are in `.claude/skills/total-scan/SKILL.md`.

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
