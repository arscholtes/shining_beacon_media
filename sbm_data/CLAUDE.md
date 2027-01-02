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
- `fresh=True` asks at the address with a throwaway value added, for a source whose own cache answers stale copies
  (the Senate Press Gallery's posts API). The file is still logged and archived under the address given.
- `redact` strips keys and tokens from anything logged. A new parameter name that carries a
  secret goes into `SECRET`.
- Every failed request raises `URLError` (an `HTTPError` when the server answered with a
  status) and keeps its row. A loader catches it with `except urllib.error.URLError` around
  one source's part and calls `refusal(con, source_id, error)`. That returns a fixed line for a
  refusal (403, 429) or no answer, and re-raises anything else. It raises `RuntimeError` once the
  source has refused or ignored every request for longer than `QUIET_LIMIT`.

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
- An episode is a draft until `publish_episode`, which needs a named editor, its YouTube video and at
  least one source. A published episode is never redrafted; what it got wrong goes in `correction`.
- A key fact on an episode names one of its own sources (the database holds it to that), and a segment
  holds at most three, as many as the Desk scene shows.

## lessons.py

Lessons for the Explainers page and the passages they rest on (`scripts/lessons.py`). A passage is one quotation from an
official document, stored only when its words are in the copy `fetch.py` saved. Spacing, HTML tags, script and style
blocks, and GovInfo margin notes written plainly as `<<NOTE: …>>` in the page's HTML, as the House Manual writes them,
are left out of the match; every other character counts. A public-law page writes its notes escaped, as
`&lt;&lt;NOTE: …&gt;&gt;`, and a passage that runs across one is refused. The link's
`#anchor` is dropped before downloading, so passages from one page share one copy.

A lesson is one of the eight in `COURSE`, drafted by the lesson writer the course names (`.claude/agents/lesson-*.md`) from a
sheet of passages. The check is plain code with four rules: a source list, every source line's words in the lesson, every
source line naming a stored passage, and 400 words at most. It judges no fact; the editor does. Publishing saves each cited
document again and refuses a lesson whose passage has left it. A lesson's facts come only from its passages, and nothing is
added or published without a named editor.

## publish_kit.py

An episode's YouTube upload (`episodes.py kit` and `thumbnail`): the title, the description with chapters, every source
and the corrections promise, and the thumbnail taken by headless Chrome from the Thumbnail page at 3840 by 2160. It
refuses what YouTube would not take: a title over 100 characters, a description over 5,000, or chapters that do not
start at 0:00, number fewer than three, or run under 10 seconds. Those limits come from YouTube's help pages.

## site_crawl.py

The total scan's crawl of our own site (`scripts/crawl_site.py`, `.claude/skills/total-scan/`). It asks only this
machine for pages and refuses any other address. That makes it a check, not a download, so it does not go through
`fetch.py` and writes nothing to the store. It follows at most five pages of one site-map pattern, chosen at random,
unless asked to go deep; a starting path marked `all` has every link on its page followed.

## scan_report.py

The total scan's report: its state in the scan folder's `state.json`, drawn as `report.html` after every change
(`scripts/scan_report.py`). Findings come most harmful first; every piece of text is escaped; the page refreshes itself only
while the scan runs.

## rundown.py

The prep sheet for an episode about one bill (`scripts/rundown.py`). It reads the same views the site does (`bill_status`,
`said_not_voted`) and works nothing out again: a roll call's result is the source's word, every fact carries its source,
and what the store does not hold is a blank naming the document needed. Every piece of record text is escaped.

## obs.py

The Yea or Nay scene collection and 4K profile for OBS (`scripts/obs_setup.py`). They are built from the collection and
profile already in OBS, so the camera and microphone stay as they were set up, and written beside them under new names,
never over them. Writing is refused while OBS runs on its own folder, because OBS writes its collections back when it
quits.

A Desk scene's document is our saved copy, loaded from our own site (`/broadcast/yea-or-nay/document`), never the
publisher's page. `editorial.episode_document` decides which copy; a segment none of whose documents is saved shows none.

The lighthouse scenes sit around the show in the same collection: Offline, Lighting up and Out to the desk before it, Home
after it, and the moves used during it, each named for when it is used. OBS opens on Lighting up. Each shows one page of
`/broadcast/lighthouse/`; a move's page reloads whenever its scene goes live, so it plays from the top. Those pages belong
to no episode, so the pre-flight leaves them out when it works out which episode the collection was made for.

## preflight.py

The checks before recording or going live (`scripts/preflight.py`). Each is PASS, FAIL (blocks recording), NOTE (worth
knowing) or YOU (only the host can check it, at the desk). It asks only this machine for pages; a document on another
site is for OBS to load, and is one of the host's checks.

While OBS runs on its own folder, the pre-flight also reads OBS's newest log, the running session:
- the profile and collection picked last;
- an audio device OBS is waiting for;
- a browser source that met a bot check.

OBS saves the selection in `user.ini` only when it quits, so that file shows what OBS opened with, not what is
picked now.

## cards.py

The record's answers to becs, the co-host (`scripts/cards.py`): six fixed questions, each answered with cards in the writers'
fact sheet's shape, so the writers' checker reads an answer as it reads a sheet. A roll call's answer is the fact sheet itself.
- A card is a fact with a link to its source. A fact the record holds no link for is left out; a bill with no page of its
  own links its dataset's address.
- `as_of` is when the store last had an answer (200 or 304) from the card's source. A source the store logs no download for,
  such as the roster files the build reads from disk or a topic's dated fact, gives `None`, never a guessed date.
- A member's office, place and party come from the latest term they have taken up. A term won and not begun comes from
  the election results file, which has no public link.
- A search is the site's search, bills only. No match is no cards, never a near miss.
- An id the record does not hold raises `LookupError` naming it.
- The command asks on a read-only connection, and a test asks every question on one, so a question that wrote would fail.

## checks.py

What a scheduled job must have done for its run to count. A job in `jobs.py` names its check; the check runs after the job
exits cleanly, on its own connection, and returns None or the words for what was not done, which the run's `job_run` row
keeps as `ran, but …`. A check that cannot run is recorded as a failure and raised.
- The vote check compares the House roll calls the floor summary named (`floor_action`) with those stored, after a wait for
  the Clerk to publish them, and the Senate's own list of votes for the Congress and session sitting today, from the copy
  the run saved, with what the run stored or asked for. It reads the store and that saved copy. `roll_calls.sitting` works
  out that session, as it does for `collect.py`, so a past session's list the history job asked for never counts.
- A Senate list that names another Congress or session than its address is the Senate having no list for the session yet.
  It passes in the session's first 30 days (`roll_calls.NEW_SESSION`) while we hold no Senate vote of the session, and
  fails otherwise; the votes loader raises on it then.
- The floor check fails while the House sits and its floor file has not answered for 15 minutes. The Senate's floor
  sources refuse in bursts of up to three hours, so they stay the loader's to count.
- The official check names each office the run no longer asks because it has refused us for a day (`official.DROP_AFTER`).
  An office in `official.SET_ASIDE` is left out of the run by decision, so the check does not count it.
- A refusal stays the loader's to count, up to `fetch.QUIET_LIMIT`; a check does not fail a run for one.

## build.py

Runs the open-dataset loaders in a fixed order, because later ones look up rows earlier
ones wrote. A new loader goes in the order its lookups need.
