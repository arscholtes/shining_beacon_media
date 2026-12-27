# How it works

Shining Beacon Media in twelve parts, from the public sources to a reader's screen and to air. Each part says what's
built and what isn't. [How it's built](How-Its-Built.md) covers the tools and the hosting in more detail.
[The information streams](Info-Streams.md) draws each stream from its source to the page or video where someone meets it.

```mermaid
flowchart LR
  subgraph sources["Public sources"]
    S1["congress-legislators, Open States,<br/>FIPS codes"]
    S2["GovInfo bill status"]
    S3["House Clerk and Senate<br/>roll calls"]
    S4["Voteview<br/>(roll calls before 2003)"]
    S5["House and Senate floor:<br/>sitting days, the week, the floor log"]
    S6["Portraits: unitedstates/images,<br/>Wikidata, Wikimedia Commons"]
  end
  J["Scheduled jobs<br/>(crontab, run_job.py)"] --> F
  sources --> F["sbm_data/fetch.py<br/>the one downloader"]
  F --> AR[("data/archive<br/>every raw file")]
  F --> L["Loaders<br/>sbm_data/loaders/"]
  L --> PR[("public_record")]
  PR --> V["Judgment views<br/>bill_status, party_line_vote,<br/>said_not_voted, member_service"]
  PR --> EV["events.detect"] --> ED[("editorial")]
  PR --> FS["Fact sheet<br/>one roll call"] --> WR["Writer agent"] --> CK["Checker<br/>plain code"] --> EDIT["Named editor"] --> ED
  V --> SITE["Website<br/>Next.js on Fly"]
  ED --> SITE
  RD[("reader")] <--> SITE
  SITE --> CF["Cloudflare"] --> READER["Readers"]
  ED --> BC["The /broadcast pages"] --> OBS["OBS on the Mac"] --> YT["YouTube (uploaded by hand)"]
  CUE["Co-host cues"] --> RB["Rulebook<br/>(becs)"] -.-> VOICE["Voice (not built)"]
```

## 1. The public record

One Postgres database holds everything, in three schemas sorted by who owns them:

| Schema | Holds | Can it be rebuilt? |
|---|---|---|
| `public_record` | Everything that comes from a public source: jurisdictions, people, terms, committees, bills, roll calls, floor status, portraits | Yes. The loaders upsert by a natural key, so a second run writes nothing that hasn't changed |
| `editorial` | What Shining Beacon's own people write: the review queue, stated positions, the feed of events, corrections, episodes, topics, shows | No. No build drops or rewrites it |
| `reader` | Readers' accounts: email, password hash, sessions, passkeys, districts, follows, alert choices | No. Owned by the website alone |

What's loaded (from the [README](../../README.md)): every jurisdiction from the country down to 1,831 cities, every
member of Congress since 1789, presidents and vice presidents, state legislators, governors, mayors, the Supreme Court,
committees, and the members-elect of the 120th Congress. Bills, actions and cosponsors from 2003 on come from GovInfo.
Roll calls come from the House Clerk (2003 on), the Senate (1989 on) and Voteview (back to 1789).

Some tables exist but nothing fills them yet: elections, executive actions, agency rules, court cases, nominations,
campaign money and social posts. Every table, its key and its writer are in [SCHEMA.md](../../SCHEMA.md).

**One owner per fact.** Each table has exactly one writer. The website reads `public_record` and `editorial` and never
writes them; the collectors never touch `reader`.

**Judgments live in one place.** How far a bill has got (`bill_status`), whether a vote went with the member's party
(`party_line_vote`), and whether a member voted against what they said (`said_not_voted`) are SQL views. Nothing else,
in Python or in the website, works them out again. A vote's result is always the source's own word, never worked out
from the totals.

## 2. The collectors and their schedule

Every download goes through `sbm_data/fetch.py`. It asks each source only whether a file changed, keeps every raw
file in `data/archive`, and logs each request in `fetch_log`. Every request names the project in its User-Agent.

The schedule is the `crontab` file, on Eastern time. Each job runs through `scripts/run_job.py`, which keeps two runs
of one job apart and records each run in `job_run`:

| When | Job | What it does |
|---|---|---|
| Every 5 minutes | `floor` | Whether each chamber is sitting, the House's actions today and its list for the week, the Senate's floor log |
| Every 5 minutes, while a chamber sits | `votes-sitting` | New roll calls |
| Every hour | `votes` | Runs anyway, so a wrong "not in session" can't hide a vote |
| 1:10 a.m. nightly | `history` | Past Congresses, up to 50 minutes a night, until every part is loaded |
| 5:00 a.m. daily | `daily` | Pulls the open datasets, rebuilds, loads the current Congress's bills, records every event |
| Sundays, 6:00 a.m. | `portraits` | Official photos and Commons images, linked and never copied |

A source that refuses (403 or 429) or doesn't answer ends only its own part of a run, and the next run asks again.
A job fails only when the source has refused every request for longer than its limit: three hours for `votes` and
`floor`, a day for `history`.

After loading, `collect.py` runs `events.detect`, which writes the site's feed (`editorial.event`): a bill introduced,
a bill becoming law, a vote scheduled, a roll call decided, a member voting against a stated position. Each real event is one row.

## 3. The website

A Next.js app in `web/`, reading the same store. It's built section by section to the design canvas: the front page,
the Floor with its seat maps, bills, votes, members, committees, the White House and the Cabinet, the courts, the
statehouses, the Congressional Wiki, topics, search, the calendar, money and elections, my representatives, sources
and methods, and the shows. A page whose data isn't loaded yet says so. Copy that has no data behind it (the front
page's top story and docket, the explainers, the About page's mission and standards) carries a SAMPLE tag.

Every page in the site map is either built or shows the "not built yet" page. The full list, with what each section
reads, is on [the website](Website.md) page.

## 4. Accounts and the staff side

A reader signs up with an email and a password, then can add a passkey. Their districts are found once from an address
(sent to the Census geocoder and kept nowhere) and stored as district ids. They can follow people and shows, and pick
alerts. No mail is sent yet (`MAIL_DELIVERY` is `console`), so there's no password reset and no alert email.

The admin answers only on its own staff address, and only to the addresses named in `ADMIN_STAFF`. It shows where the
record stands, how each source's last request went, the review queue's count, and links to the infrastructure. It
reads; it doesn't write.

## 5. The journalism

- **The fact sheet** (`sbm_data/writers.py`, `scripts/writers.py sheet`): one roll call as a list of facts, each with
  its source link, plus every member's answer. It's the only source of facts a writer has.
- **The writers**: ten Claude Code agents (`.claude/agents/writer-*.md`), each writing in the habits of mind of a
  historical writer: Franklin, Lincoln, Wells, Twain, Douglass, Bly, Madison, Addams, Muir and Whitman. They share one set
  of rules ([docs/writers/rules.md](../writers/rules.md)): every number, date, name and quotation comes from the sheet;
  no guessing at motives; no advice on how to vote; no praise or blame for a side.
- **The checker** (`writers.check`): plain code, no model. It fails closed: any number, date, name or quotation it can't
  find on the sheet is a problem, and the writer rewrites.
- **Publishing**: an article is a draft until a named editor publishes it, and no script or agent publishes. Storing
  articles and their public page are in draft pull requests #101 and #102, not yet on `main`, so no article is on the
  site today.

## 6. The shows

The store holds seven shows (`editorial.show`): Yea or Nay, The Whip Count, Faithfully Executed, So Ordered, The Several
States, Among Nations and In Congress Assembled, each with what it covers and a proposed slot. Each has a rundown of five
or six segments (`editorial.show_segment`); Yea or Nay's is The Question, Bill Breakdown, The Ledger, For & Against, Where
They Stand, Your Call.

An episode is drafted, given the documents it shows and up to three key facts per segment, and published by a named
editor once its video is on YouTube (`scripts/episodes.py`). `scripts/rundown.py` writes the prep sheet for one bill.
`episodes.py kit` writes the YouTube title, description with chapters, and thumbnail. See
[the broadcast system](Broadcast-System.md).

## 7. On-air graphics and OBS

The website serves the on-air graphics as pages: six Yea or Nay scenes under `/broadcast/yea-or-nay/` and eight
lighthouse scenes under `/broadcast/lighthouse/`. For air they run from a production build on this Mac
(`npm run broadcast`, port 3213), never the development server. `scripts/obs_setup.py` writes the OBS scene collection
and a 4K profile for one episode, and `scripts/preflight.py` checks OBS, the graphics, the episode and the disk before
every take. A segment's document is always Shining Beacon's saved copy, never the publisher's live page.

## 8. The co-host

The `becs` repo holds the AI co-anchor. Built: its cue format, a rulebook in code (a figure or quote needs a source,
two sentences and 45 words at most, a correction waits for a person, every cue is a rehearsal), and a run that opens by
saying it's an AI, voices only what passes, and logs every cue. Not built: a model writing its lines (a stand-in reads
scripted cues), a voice, and hearing the host. On screen it's the lighthouse's light, the sun in the Capitol's dome, with a lower third saying it's an AI.
See [the co-host](Cohost.md).

## 9. Channels

- **YouTube**: each episode's kit is made by `episodes.py`. Uploading is by hand; there's no upload code.
- **Twitch**: no channel and no code yet.
- **The site's own live page** (`/live`) says nothing of Shining Beacon's is on air yet, and points to the raw floor feeds.
- **Social accounts**: the store has tables for them; nothing posts or reads.

## 10. Hosting

Two Fly.io apps in Ashburn (`iad`), with Cloudflare in front of every public address:

- `shining-beacon-media`: the website, one machine.
- `shining-beacon-collectors`: the scheduled jobs, run by supercronic, with a mounted disk for raw files.
- The database: Fly's Managed Postgres, Postgres 18.

The live site is open to everyone (`SITE_ACCESS=open`). A request that reaches Fly without going through Cloudflare is
sent back through it (`SITE_FRONT=cloudflare`). See [How it's built](How-Its-Built.md#hosting).

Per the Dec 9 systems overview (not checked here), a second checkout on the Mac also runs the same jobs against a local
database through Herald, the scheduler.

## 11. Watching and checking

- **The total scan** (`/total-scan` in Claude Code): runs every test suite and the production build, crawls the site,
  drives every control in Chrome, reads the collectors' health, and writes one report. It reports and never fixes.
- **Warden**, one of the working sessions, watches the services and logs, builds fixes for live breakage, and runs deploys.
- **Herald jobs**: a Monday reminder when the review queue has notes waiting more than a week, and a daily check on the
  domains.
- **The review queue** (`editorial.review_item`): each odd part of the record the loaders keep as published (a voter
  with no person, totals that disagree) stays open until a named person closes it.

## 12. The design canvas and the working sessions

Every screen, show and on-air graphic was designed first on the Shining Beacon Media canvas, a Claude Design artifact.
It's the source of truth, and `docs/BUILD_BRIEF.md` maps each route to its artboard. Every design is in this wiki;
see [Home](Home.md).

The work itself moves through five Claude Code sessions with fixed jobs: **forge** plans and builds to a draft pull
request, **shepherd** takes it through review, **warden** watches the services and deploys, **pilot** holds the day's
state, and **mentor** teaches. [How it's built](How-Its-Built.md#how-a-change-moves) has the steps.
