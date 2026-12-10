# How it's built

The tools, the layout of the repository, where it runs, how it's tested, and how a change gets from an idea to the live
site. [How it works](How-It-Works.md) says what each part does.

## The stack

| Part | Built with | Versions (from the repo's own files) |
|---|---|---|
| Collectors and the store's code | Python, plain SQL through `psycopg`, no ORM | Python 3.12 or newer; the images run `python:3.15-slim`. Runtime packages: `pyyaml>=6`, `psycopg[binary]>=3.2`. Tests add `pytest>=8` |
| The store | Postgres | Postgres 18, both on Fly and in Docker on the Mac (`compose.yaml`); the README asks for 15 or newer |
| The website | Next.js and React, in TypeScript | `next ^16.4.3`, `react ^19.3.0`, `typescript ^7.0.2`; the image runs `node:26-slim` |
| The website's database access | `postgres` (the Postgres.js client) for reading; Drizzle for the `reader` schema's migrations | `postgres ^3.4.9`, `drizzle-orm ^0.45.4`, `drizzle-kit ^0.31.11` |
| Passkeys | SimpleWebAuthn | `@simplewebauthn/server ^14.1.0`, `@simplewebauthn/browser ^14.0.0` |
| The website's tests | Vitest | `vitest ^5.0.4` |
| The collectors' scheduler | supercronic | v0.2.52, checked against its release checksums in `Dockerfile.production` |
| Hosting | Fly.io, with Cloudflare in front | see [Hosting](#hosting) |
| On air | OBS, with the website's `/broadcast` pages as browser sources | OBS 33.0.3 on the Mac, per the Dec 8 lighthouse plan (not checked here) |
| The co-host | Python, in the separate `becs` repo | Python 3.12, `jsonschema`; see [the co-host](Cohost.md) |

The collectors download with the standard library and parse XML with it too. A new dependency needs a stated reason.

## The repository

```
SCHEMA.md               every table: what it's for, its key, who writes it
db/schema.sql           the store's definition, applied on connect when its checksum changes
sbm_data/               the collectors' code
  fetch.py              the one downloader
  loaders/              one loader per source
  build.py              runs the open-dataset loaders in order
  events.py             the site's feed of events
  editorial.py          the review queue, stated positions, corrections, episodes, topics
  writers.py            the fact sheet and the checker
  jobs.py               the scheduled jobs, their locks and their record in job_run
  obs.py, preflight.py  the OBS scene collection and the checks before a take
  rundown.py, publish_kit.py   the prep sheet, and the YouTube title, description and thumbnail
scripts/                thin command-line entry points (collect.py, run_job.py, episodes.py, obs_setup.py, ...)
tests/                  pytest, against a real Postgres database
crontab                 the collectors' schedule
Dockerfile, compose.yaml          the development system
Dockerfile.production, fly.toml   the collectors' image and Fly settings
web/                    the website (Next.js)
  app/                  one folder per route; app/broadcast/ for OBS; app/admin/ for staff
  components/           shared components; components/broadcast/ for the on-air scenes
  lib/                  the site's rules; lib/db/ for every query
  tests/                Vitest
  Dockerfile.production, fly.toml   the website's image and Fly settings
docs/                   the build brief, development guide, coverage, election-night runbook, writers' rules
.claude/agents/         the ten writer agents
.claude/skills/         the total scan
```

Every folder has its own `CLAUDE.md` with the rules that apply only there.

## Running it on the Mac

`docker compose up --build` starts three services: `db` (Postgres 18 with `sbm_dev`, `sbm_test` and `sbm_web_test`, on
`localhost:5433` and open to this machine only), `collector` (Python with the collectors' packages) and `web` (the
website in development mode at http://localhost:3210). The repo is mounted into both, so a saved file is the file that
runs. `docs/DEVELOPMENT.md` has the daily commands and the PyCharm setup.

To build the store from the open datasets:

```bash
export SBM_DATABASE_URL=postgresql:///sbm_dev
scripts/fetch_sources.sh
python3 scripts/build_db.py --congress-watch ../congress-watch/data/members.json
```

## Hosting

| Piece | Where | Size (from docs/ELECTION_NIGHT.md, measured Dec 8, 2026) |
|---|---|---|
| The website, app `shining-beacon-media` | Fly.io, region `iad` (Ashburn) | One machine, `shared-cpu-1x`, 1 GB |
| The collectors, app `shining-beacon-collectors` | Fly.io, region `iad` | One machine, `shared-cpu-1x`, 1 GB, with a mounted disk at `/app/data` |
| The database | Fly Managed Postgres, Basic plan | Postgres 18 |
| The public address | shiningbeaconmedia.com, proxied by Cloudflare | |

How the pieces are set up:

- **The website's image** (`web/Dockerfile.production`) builds the site and starts it. It refuses to start without
  `DATABASE_URL`, `SITE_URL`, `ADMIN_URL`, `MAIL_DELIVERY`, `SITE_ACCESS` and `SITE_FRONT`. Before every deploy Fly runs
  `npm run db:migrate:env` (the `reader` tables) on the new image; a failure stops the deploy. Fly's health check asks
  `/up`, which answers once the database does.
- **Settings** that aren't secret live in `web/fly.toml`. The database address, the site and admin addresses and the
  staff list are Fly secrets, never in the repo.
- **`SITE_ACCESS`** is `open` for the live site. `password` puts every page behind one shared value, for a closed copy.
  It has no default, so a copy that isn't told how it's reached refuses to start.
- **`SITE_FRONT=cloudflare`**: every address is proxied by Cloudflare, and a request that reaches Fly directly is sent
  back through it.
- **The collectors' image** (`Dockerfile.production` at the root) copies the code in and runs supercronic on the
  `crontab` file, on Eastern time. It checks it can open the store (`scripts/check_store.py`) before the scheduler starts.
- **Both apps** use the database's direct address. The pooled address refuses the startup settings each one sends (a
  10-second statement timeout for the site, a search path for the collectors).
- **Election nights** have their own runbook, [docs/ELECTION_NIGHT.md](../ELECTION_NIGHT.md): no deploys from noon
  Eastern on election day to noon the next day, and what to scale up, in what order, at what cost. It says none of it
  has been done yet.

## The tests

Everything is built test first, the website and the SQL views included.

| Suite | How to run it | Notes |
|---|---|---|
| Python (36 test files) | `SBM_TEST_DATABASE_URL=postgresql:///sbm_test pytest` | Against a real Postgres database, never a stand-in. Each test starts from an empty schema. No test makes a network request; a local web server serves trimmed real samples of each source |
| The production images | `pytest -m image` | Builds and runs both images in Docker, from the Mac. Plain `pytest` skips them |
| Website unit tests (29 of the 52 test files) | `cd web && npm test` | No database |
| Website database tests (23 of the 52) | `npm run db:test` once, then `npm run test:db` | Against `sbm_web_test` |
| Types | `npm run typecheck` | |
| The total scan | `/total-scan` in Claude Code | Every suite, the production build, a crawl of the site, every control in Chrome, the collectors' health; one report, no fixes |

Rules every test keeps: a rule stated in `SCHEMA.md` has a test that states it too; a new loader has a test that a
second run writes nothing; fixture files are trimmed real samples, never a shape a source never sends; and no fixture
attaches an invented vote, quote or flip to a real person.

Every Python and shell file also has teaching notes (`#~` comments), written with the code, stored outside the repo
and taken out before each commit.

## How a change moves

1. **A plan the owner approves**, written as an annotatable page outside the repo. No code, tests included, before the approval.
2. **A branch and a worktree** under `.claude/worktrees/`, off `origin/main`.
3. **The failing tests**, committed and pushed on their own, so the history shows them failing.
4. **The code that passes them**, committed and pushed.
5. **A draft pull request** whose description says what changed, why, what was decided and rejected, what was verified
   and how, and what's out of scope.
6. **Review**, then merging only on the owner's yes.
7. **Deploy**: `fly deploy` from `web/` for the site or from the root for the collectors.

One pull request is one intent. Anything unrelated gets its own commit or its own pull request.

### Who does which part

The work runs as five Claude Code sessions with fixed jobs, plus a scheduler:

| Session | Its job |
|---|---|
| forge | Research, plans and building, up to a draft pull request |
| shepherd | Takes pull requests through review to merged |
| warden | Watches the services and logs, runs deploys, builds fixes for live breakage |
| pilot | Holds the day's state and the open loops |
| mentor | Picks out what's worth learning and teaches it |
| herald | Not a session: the scheduler that runs the Mac's timed jobs and sends their messages |

Only the owner approves a plan, says yes to a merge, or makes something public.
