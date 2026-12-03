---
name: total-scan
description: Use when the user runs /total-scan, or asks for a total scan or a full check of Shining Beacon Media. It runs every test suite, crawls every page, drives every control and flow in Chrome, and checks every collector, then writes one annotatable report. Pass "watch" to watch it happen. It reports only and never fixes.
---

# Total scan

Four passes over the whole project, then one report. Run it only when the user asks. The Chrome pass runs in this
session and spends tokens, so it is never scheduled.

`/total-scan watch` brings the scan's Chrome window forward, opens a live progress bar, and opens the report as it fills
in. `/total-scan` alone runs quietly and opens the report at the end. Either way, evidence is saved screenshots in the
scan folder (Chrome's GIF export never reaches a folder).
Add `deep` to make the crawl follow every link, which can take hours.

## Rules

- **Report, never fix.** Each finding goes in the report. Fixes are planned from it afterwards, as their own changes.
- **Never run a collector** (`collect.py`, `build_db.py`, `daily.sh`) or a scheduled job. The scan asks no data source anything.
- **Never write to `public_record` or `editorial`.**
- **The only `reader` rows the scan writes are its own test reader's,** `total-scan@example.test`. The scan creates it by signing in, and removes it at the end through the site's own Delete my account. The owner approved this exception. Never touch any other reader's rows.
- **Never put a sign-in link or token in chat or the report.** Read them from the log with `grep`.
- **Outside requests:** only the Census geocoder (item 28 of the checklist twice, and onboarding's address in item 30), and the portraits Chrome loads on the pages it opens.
- Do not read `.env` or `.env.local`.

## Setup

Run each of these steps, in order.

1. **Make the scan folder.** `S=~/Developer/planning_docs/total-scans/$(date +%Y-%m-%d-%H%M)`. Make it, with `shots/` inside. Everything the scan makes goes there.
2. **Prepare the scan checkout.** The repo is `R=~/Developer/shining_beacon_media`, and the scan's own checkout is `$R/.claude/worktrees/total-scan-run`.
   - Create it at `origin/main` if it's missing; otherwise `git fetch` and `git reset --hard origin/main`. It's the scan's, and nothing is edited in it.
   - Run `npm ci` in its `web/` when `package-lock.json` changed since the last scan.
3. **Count the work.** Write `0 48` to `$S/progress.txt`. The total is 8 + 1 + 35 + 4:
   - pass 1's 8 checks;
   - the crawl, counted as 1;
   - the 35 checklist items;
   - pass 4's 4 steps.

   After each check, append a line `<done> <total> <what just finished>`.
4. **Start the report.** `scripts/scan_report.py` (run from `W`) keeps the scan's state in `$S/state.json` and draws `$S/report.html` after every change. The page refreshes itself every ten seconds until the scan is done.
   - Start with `python3 scripts/scan_report.py $S pass 1 running`.
   - Record every check with `... check <pass> <name> <pass|fail|warn|skip> <detail>`.
   - Record every finding with `... finding <broken|wrong|stale|cosmetic> <title> <where> <how to see it> [evidence files]`.
   - Record what was covered with `... covered <what> <detail>`.
   - With `watch`, `open $S/report.html` now.
5. **With `watch`, open the progress bar:**

   ```
   osascript -e 'tell application "iTerm" to tell current session of (create window with default profile) to write text "python3 ~/.claude/skills/progress/scripts/bar.py --title \"Total scan\" --probe \"tail -1 '"$S"'/progress.txt\""'
   ```

## Pass 1: suites and state

The scan checkout is `W`, and these run in it. Record each result, with the failing output when one fails.

1. **pytest**, on a database made for the scan:
   - `createdb sbm_scan_$(date +%s)`;
   - `SBM_TEST_DATABASE_URL=postgresql:///<that> python3 -m pytest -q`;
   - `dropdb` it after, even when the tests fail.
2. **vitest unit:** `npx vitest run --project unit` in `web/`.
3. **vitest database:**
   - bring `sbm_web_test` up to date: `psql -X -q sbm_web_test -f db/schema.sql`, then `DATABASE_URL=postgresql:///sbm_web_test node node_modules/drizzle-kit/bin.cjs migrate`;
   - then `DATABASE_URL=postgresql:///sbm_web_test npx vitest run --project db`.
4. **Typecheck:** `npm run --silent typecheck`.
5. **Production build:** `DATABASE_URL=postgresql:///sbm_dev npm run build` in `web/`. The build reads the store while it collects page data, so it needs the address. A failure here is a finding, and the crawl then can't run.
6. **The dev store's schema:**
   - `shasum -a 256 db/schema.sql` must equal health.sql's "schema applied".
   - The count of `web/drizzle/*.sql` must equal `select count(*) from drizzle.__drizzle_migrations` in `sbm_dev`.
7. **Checkouts:**
   - `git -C ~/Developer/shining_beacon_media-runner rev-parse HEAD` equals `origin/main`, or is at most the one morning behind;
   - the site on 3213 serves `main`: `lsof -p $(lsof -ti tcp:3213 | head -1) -a -d cwd` shows its checkout, and that checkout's HEAD.
8. **Explainer notes:** `python3 ~/.claude/skills/toggleexplainer/scripts/progress.py .`. Report the stale files by name.

## Pass 2: the crawl

1. **Start the scan server** from `W/web`, in the background:

   ```
   DATABASE_URL=postgresql:///sbm_dev MAIL_DELIVERY=console SITE_URL=http://localhost:3215 npx next start -p 3215 > $S/server.log 2>&1
   ```

   Wait until `curl -s -o /dev/null -w '%{http_code}' http://localhost:3215/` answers 200.
2. **Build the seeds.** Copy `seeds.txt` (beside this file) to `$S/seeds.txt`. Its `all /` line makes the crawl follow every link on the front page, past the random five a pattern gets. Append the path column of `psql -X -At -F ' ' sbm_dev -f examples.sql`, plus these variants of the sitting House member's path:
   - `?f=broke`
   - `?page=2`
   - `#record`, which the crawl checks as an anchor.
3. **Crawl.** From `W`: `python3 scripts/crawl_site.py --base http://localhost:3215 --seeds $S/seeds.txt --out $S/crawl.json`, adding `--deep` with `deep`.
4. **Read the results:**
   - **The findings in `crawl.json`:** each becomes a report finding, with the page that linked it.
   - **The slowest pages:** the ten slowest go in the report.
   - **Server errors:** any error lines in `$S/server.log` (`grep -n "Error\|⨯\|Unhandled"`).

## Pass 3: Chrome

1. **Open the scan's tab group:** `tabs_context_mcp` with `createIfEmpty`, then a new tab.
   - With `watch`, the user is watching that window.
   - Quietly, leave it wherever Chrome puts it. If screenshots come back blank because the window is hidden, say so in the report instead of retrying.
2. **Work through `chrome-checklist.md`** item by item, against `http://localhost:3215`. Screenshots are taken with `save_to_disk` and copied into `$S/shots/`.
3. **When it's done:** close the scan's tabs, and confirm with psql that the test reader is gone.

## Pass 4: the crawlers

Read-only. Nothing is run.

1. **Jobs:** `hermes -p herald cron list`. For each `sbm-*` job, check its last result and when it ran, against its schedule:
   - a job that failed, or should have run and didn't, is a finding;
   - for a failing one, add the error lines from `hermes -p herald cron runs <id>`.
2. **Each query in `health.sql`,** against `sbm_dev`:
   - refusals and timeouts per source;
   - sources whose last success is older than their job's schedule allows;
   - the review queue;
   - whether the newest roll call is recent while the chambers sit;
   - portrait coverage.
3. **History progress:** read `~/Developer/shining_beacon_media-runner/data/logs/history.json` for parts done and failed. Don't run `collect.py history --status`: it connects with `db.connect`, which can apply the schema.
4. **Locks and logs:**
   - list the job adapters in `~/.hermes/profiles/herald/scripts/sbm-*.sh` that take no `lockf`;
   - read the tails of today's logs in the runner's `data/logs/` for anything a passing job printed as a warning.

## The report

`$S/report.html` ends with these sections:
- **The findings,** most harmful first: broken, then wrong, then stale, then cosmetic. Each says what, where, how to reproduce it, and its evidence: a screenshot or log lines from the scan folder.
- **What was covered:** pages crawled and their patterns, checklist items passed, jobs and sources checked.
- **What was not covered, and why:** passkeys by hand, and anything skipped.

Finish it with `python3 scripts/scan_report.py $S done`, which stops the refresh. Then `python3 ~/.claude/skills/annotate/inject.py $S/report.html` and `open` it.

## Afterwards

- Stop the scan server.
- Drop any scan database that's left.
- Close the progress bar's window if `watch` opened it.
- Tell the user, in a few lines:
  - the findings by severity;
  - where the report is;
  - that they can mark it up and paste the notes back.

  Fix nothing.
