# Development

How to run, test and debug Shining Beacon Media. The whole system runs in Docker, and
PyCharm runs and debugs the code inside it.

## The system

`compose.yaml` defines three services:

| Service | What it is | Reached from the Mac at |
|---|---|---|
| `db` | Postgres 18 with `sbm_dev`, `sbm_test` and `sbm_web_test`. Data is kept in a Docker volume. | `localhost:5433`, user `sbm`, no password |
| `collector` | Python 3.15 with the collectors' packages. Stays running so scripts and tests run in it. | `docker compose exec collector ...` |
| `web` | Node 26 running the website in development mode. | http://localhost:3210, debugger on port 9229 |

The repo folder is mounted into `collector` and `web`, so a file you save in PyCharm is the
file the container runs. Nothing needs rebuilding after an edit.

The database asks for no password because its port is open to this machine only
(`127.0.0.1`). `tests/test_dev_environment.py` fails if that changes.

## First time

1. Start Docker Desktop.
2. In PyCharm, pick **Start everything** in the run menu (top right) and press play. The
   first run builds two images and takes a few minutes.
3. Run **Fetch sources**, then **Build database**. The build takes about a minute.
4. Open http://localhost:3210.

Without PyCharm the same steps are:

```bash
docker compose up --build
docker compose exec collector scripts/fetch_sources.sh
docker compose exec collector python3 scripts/build_db.py
```

API keys, when a source needs one, go in `.env` at the repo root (copy `.env.example`).
The file is not committed. The database addresses in it are ignored inside Docker;
`compose.yaml` sets those.

## Every day

| To do this | Press | Or type |
|---|---|---|
| Start the system | **Start everything** | `docker compose up --build` |
| Stop it | **Stop everything** | `docker compose down` |
| Run the Python tests | **Python tests** | `docker compose exec collector pytest` |
| Run one Python test | the green arrow beside it in the editor | `docker compose exec collector pytest tests/test_floor.py -k week` |
| Run the website's tests | **Website tests**, **Website database tests** | `docker compose exec web npm test` |
| Load floor status, bills, roll calls | **Collect floor**, **Collect bills**, **Collect votes** | `docker compose exec collector python3 scripts/collect.py floor` |

`docker compose down` keeps the database. `docker compose down -v` deletes it, along with
the website's installed packages; everything in `public_record` can be rebuilt, but
anything in `editorial` or `reader` is gone.

The **Build database** button leaves out the 120th Congress roster, which lives in another
repo. To include it, copy that repo's `data/members.json` to `data/raw/members.json` and add
`--congress-watch data/raw/members.json` to the button's parameters.

## Set up PyCharm once per checkout

These three settings live in PyCharm, not in the repo, so each checkout or worktree you
open needs them once. The run buttons themselves come from `.run/` and appear on their own.

### 1. The Python interpreter

1. **Settings** (Cmd+,) › **Python** › **Interpreter** › **Add Interpreter** › **On Docker Compose**.
2. Server: **Docker**. Configuration file: `compose.yaml`. Service: **collector**. **Next**.
3. PyCharm starts the service and looks inside it. Choose **System Interpreter**,
   `/usr/local/bin/python3`, and **Create**.
4. Back in the interpreter settings, make sure the new interpreter is selected for the project.

From then on, pressing play or debug on any Python button starts the database and the
collector if they are not running. This needs a PyCharm licence that includes Docker
support.

### 2. The database panel

**Database** tool window › **+** › **Data Source** › **PostgreSQL**. Host `localhost`, port
`5433`, user `sbm`, no password, database `sbm_dev`. Tick the three schemas
`public_record`, `editorial` and `reader`.

### 3. Node, for the editor

**Settings** › **Languages & Frameworks** › **Node.js**. Point it at the Node on the Mac.
This is only for the editor's code help; the website itself runs in Docker.

## Debugging

**Python.** Set a breakpoint and press the debug button beside **Python tests**, **Build
database** or any **Collect** button. To debug one test, use the green arrow beside it and
choose **Debug**.

**The website's server code.** With the system running, choose **Attach to website** and
press debug. It connects to port 9229. Breakpoints in server actions and server components
stop there. Code that runs in the browser is debugged in the browser's own tools.

## When things change

| What changed | Do this |
|---|---|
| `requirements.txt` or `requirements-dev.txt` | `docker compose build collector`, then restart |
| `web/package.json` or its lock file | `docker compose build web`, then `docker compose run --rm web npm ci` |
| `db/schema.sql` | Nothing. The collectors apply it the next time they connect. |
| The website's tables (`web/lib/db/schema.ts`) | `docker compose exec web npm run db:generate`; the migration runs when `web` next starts |

## Checked and not checked

Run on 2026-11-24, from the command line: the three services start, the three databases
exist, the Python tests and both sets of website tests pass inside Docker, the sign-in
page loads, and the debugger port answers.

Not yet run inside PyCharm: the run buttons, the interpreter steps above (the menu names
are from memory and may differ slightly), a Python breakpoint stopping, and **Attach to
website** stopping at a breakpoint. Also not measured: how quickly a saved file reaches the
running website through the mounted folder.

## Known limits

- Port 3210 can serve one website at a time. Stop a website started on the Mac with
  `npm run dev` before starting the system.
- Starting `web` creates an empty `web/.env.local` on the Mac if there is none. It is not
  committed. To run the website on the Mac instead, fill it in from `web/.env.example`.
- The `collector` and `web` images are for development: the repo is mounted into them.

## The image that serves the live site

`web/Dockerfile.production` copies the website's code in, builds it, and starts the built site as the `node` user.
It reads `DATABASE_URL`, `SITE_URL`, `ADMIN_URL`, `MAIL_DELIVERY`, `SITE_ACCESS` and `SITE_FRONT` when the container starts and stops,
naming the setting, when one is missing. With `SITE_ACCESS=password` everything it serves asks for the value in
`SITE_PASSWORD`, except `/up`, which the host's health check asks. `web/fly.toml` is Fly's settings for it.
On Fly its `DATABASE_URL` is the database's direct address too. The site's connections ask Postgres to cancel any
statement past 10 s, and the pooled address refuses that setting as each connection opens ("unsupported startup
parameter: statement_timeout").

```bash
docker compose --profile production up --build site                 # the built site on localhost:3216, against sbm_dev
docker compose --profile production run --rm site npm run db:migrate:env   # the website's tables, as Fly's release command runs it
pytest -m image                                                     # builds and runs the image; from the Mac, not inside a container
```

`Dockerfile.production` at the repo root is the collectors' image: the code and the runtime packages copied in, and
supercronic running the `crontab` file as its command, on Eastern time. `/app/data` is a mounted disk. `fly.toml` at
the repo root is Fly's settings for it. On Fly its `SBM_DATABASE_URL` is the database's direct address: through the
pooled one, which `fly mpg attach` sets, every job fails as it connects ("unsupported startup parameter in options:
search_path"), as the first scheduled run did.

```bash
docker compose --profile production up --build jobs      # the six data jobs on their schedule, against sbm_dev
```

Starting `jobs` asks the real sources on the real schedule, the nightly history load included, and applies this
checkout's `db/schema.sql` to `sbm_dev`.

The website's build takes about two and a half minutes. Most of that is one step: the build loads every page with a database
address nothing answers at, and waits for each attempt to give up.
