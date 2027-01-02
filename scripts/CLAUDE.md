# scripts: command-line entry points

Thin wrappers. A script parses arguments, opens the database, calls into `sbm_data`,
commits and prints what happened. Logic belongs in `sbm_data`, where tests reach it.

| Script | Does |
|---|---|
| `fetch_sources.sh` | Clones or updates the open datasets into `data/raw` |
| `build_db.py` | Loads those datasets into the store |
| `collect.py` | Fetches and loads one online source: `bills`, `votes`, `floor` or `official`; or past Congresses, `history`. `votes --name-bills` reads the saved vote files once, for the bill each names, and downloads nothing |
| `run_job.py` | Runs one scheduled job by name through `sbm_data/jobs.py`: its lock, its row in `job_run`, its exit status kept, and for a job with a check (`sbm_data/checks.py`) a failure when it exited cleanly but missed its work. Tells healthchecks.io each run's start and end when `SBM_HEALTHCHECKS_URL` is set. With `--again`, the job's second try, run only when its last run failed. What the `crontab` file calls |
| `check_store.py` | Opens the store as every job does and exits non-zero when it cannot. The collectors' image runs it before the scheduler starts |
| `daily.sh` | The morning job: `fetch_sources.sh`, `build_db.py`, then `collect.py bills`. Quiet unless a step fails or a table loses more than 1% of its rows |
| `crawl_site.py` | The total scan's crawl: fetches our own site from a list of starting paths and writes every page and finding as JSON. Asks only this machine |
| `scan_report.py` | Adds a check, finding or coverage line to a total scan's report and draws it again; `done` stops its refresh |
| `episodes.py` | Drafts an episode, adds the documents it shows and its key facts, lists them in rundown order, writes its YouTube kit (`kit`: title and description with chapters; `thumbnail`: taken by Chrome), and publishes it under `SBM_EDITOR` once its video is up |
| `rundown.py` | Writes the prep sheet for an episode about one bill: the store's facts for each segment of the show's rundown, each with its source, and blanks naming what a person must find |
| `writers.py` | `sheet VOTE_ID` prints the fact sheet a writer agent drafts one roll call from; `check DRAFT.json SHEET.json` prints what in a draft is not on its sheet and exits 1 when anything is. A writer is run with `claude --agent writer-NAME -p "The fact sheet is at PATH. Write your draft."` |
| `cards.py` | Prints the record's answer to one question as JSON cards, for becs, the co-host: a bill, a roll call, a member, a member's votes, a topic, or a search of bill numbers and titles. Its questions run on a read-only connection. An id the record does not hold is named on stderr, with exit status 1 |
| `articles.py` | Stores a writer's draft about one roll call (`store`; checked against the record's own fact sheet, and refused when the checker finds a problem), lists drafts and published articles, and publishes one under `SBM_EDITOR` |
| `backstage.py` | Checks a week of Backstage strips (`check`, no database), stores it as drafts (`store`), approves the week from a Monday under `SBM_EDITOR` (`approve`), puts one day's draft up with nobody's approval and records that (`post`), takes one off the site (`withdraw`), gives one its YouTube video (`video`), and lists them. A whole week needs a strip in every studio. Each week also carries the story so far in a studio, which `withdraw-so-far` takes off |
| `daily_strip.py` | The evening's Backstage strip: prints what the writer is given for the next morning (`brief`, beside the store), and has Claude's own command write the strip from it (`write`, no store needed). Plain code and a second reading decide; when nothing passes there is no strip that day. |
| `lessons.py` | Adds a passage a lesson may rest on under `SBM_EDITOR` (`passage`: saves the official document and refuses words our copy does not hold), and lists them; prints the sheet a lesson writer is handed (`sheet LESSON_ID PASSAGE_ID...`), stores its draft (`store`; refused when the check finds a problem), lists the lessons, and publishes one under `SBM_EDITOR` once each passage it cites is still in the newest copy of its document. A lesson writer is run with `claude --agent lesson-NAME -p "The lesson sheet is at PATH. Write your lesson."` |
| `topics.py` | Opens a topic the site follows under `SBM_EDITOR` (`open`), says which bills belong to it (`add`), gives it its one dated fact with the link it comes from (`date`), adds what is known and not known from a file (`facts`), takes a wrong fact off into the corrections log (`withdraw`), sets the words it lists government notices for (`watch`), closes it, and lists its bills and facts |
| `obs_setup.py` | Writes the Yea or Nay scene collection and the 4K profile into OBS for one episode, beside the existing ones, which it copies from and never changes. Quit OBS first |
| `preflight.py` | The checks before every recording or live session: OBS, the graphics, the episode's record and the disk, then what only the host can check. Exits non-zero when anything fails |
| `design_wiki.py` | Writes the design wiki's pages (`docs/wiki/Design-*.md`, `Designs.md`) from the canvas snapshots in `docs/wiki/canvases/` (`write`), and lists every board with no picture yet, exiting 1 while any is missing (`check`). Asks nothing of the network or the store |
| `positions.py` | Proposes, lists, approves and rejects stated positions; lists and closes (`resolve`) notes on odd parts of the record |

## Rules

- The database comes from `SBM_DATABASE_URL`. Read it with `os.environ[...]` so a missing
  value stops the script; never fall back to a default database.
- Every script is safe to run again at any time, because the scheduler will do exactly that.
- Print what changed: counts per step and "changed rows". A run that changed nothing says so.
- A failure exits non-zero with the error. Do not catch an error to keep a job green.
- A request a source refuses (403, 429) or does not answer is the one failure a run outlives: the
  loader ends that source's part, `fetch.refusal` gives the line the run prints under `refused`, and
  the next run asks again. The run fails once the source has refused or ignored every request for
  longer than its limit (`fetch.QUIET_LIMIT`, three hours; a day for `history`).
- `collect.py history` is the one exception, and only for a failure already reported: a part that
  fails again with the error it already had is printed and kept in its record, but does not exit
  non-zero again. A part newly failing, or failing differently, does.
- `collect.py` runs `events.detect` and `editorial.note_oddities` after loading, then commits once.
- An editor's name comes from `SBM_EDITOR`. No script approves anything without one.
- A new online source is a new choice in `collect.py`, not a new script. Add its command
  and its schedule to the README in the same change. A job that runs on the schedule is also an entry in
  `sbm_data/jobs.py` and a line in the `crontab` file; a test fails when the two disagree.
