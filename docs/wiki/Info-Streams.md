# The information streams

Information reaches Shining Beacon by five streams. All five meet in one Postgres database, and everything a reader or
viewer sees is read from it. This page draws each stream from its source to the place someone meets it. Solid lines
run today. Dashed lines are drafts or planned. [How it works](How-It-Works.md) explains each part in words.

Drawn from `main` at `673ca1c` on Dec. 26, 2026.

## 1. The whole picture

```mermaid
flowchart LR
  subgraph PUB["Public sources"]
    direction TB
    P1["Congress<br/>GovInfo bills, House Clerk and<br/>Senate roll calls, floor schedules, Voteview"]
    P2["People and places<br/>congress-legislators, Open States,<br/>FIPS codes"]
    P3["Portraits<br/>unitedstates/images, Wikidata, Commons"]
    P4["The world<br/>UCDP armed conflicts, flag-icons"]
  end
  subgraph OURS["Our own people"]
    direction TB
    O1["Editors<br/>positions, topics, episodes"]
    O2["Writer agents<br/>articles, lessons"]
    O3["congress-watch<br/>the 120th Congress roster"]
  end
  subgraph FLY["Fly.io"]
    COL["Collectors machine<br/>crontab and run_job.py"]
    DB[("Postgres<br/>public_record, editorial, reader")]
    WEB["Website<br/>Next.js"]
  end
  P1 & P2 & P3 & P4 --> COL --> DB
  O1 & O2 --> DB
  O3 --> COL
  WAR["The 2025 use-of-force report<br/>quoted in web/lib/war-monitor.ts"] --> WEB
  DB --> WEB --> CF["Cloudflare"] --> R["Readers"]
  R -- "accounts, districts, follows" --> WEB
  DB --> SHOW["Rundown sheets and<br/>the /broadcast pages"] --> REC["Recorded on the Mac<br/>OBS or becs"] --> YT["YouTube"]
  YT -- "the video's id, by episodes.py" --> DB
```

| Stream | Comes from | Who puts it in | Section |
|---|---|---|---|
| The public record | Official and open sources | The collectors, on a schedule | [2](#2-the-public-record) |
| What our people write | Editors and writer agents | A named person publishes each piece | [4](#4-what-our-people-write) |
| Shows and video | The record, recorded on the Mac | An editor lists each episode after its upload | [5](#5-shows-and-video) |
| Readers | The reader | The website alone | [6](#6-readers-and-staff) |
| Designs | The design canvas | The wiki script, then the build | [7](#7-designs-to-pages) |

## 2. The public record

Each job in the `crontab` runs through `scripts/run_job.py`, which keeps two runs of one job apart and records each
run in `job_run`. Times are Eastern.

```mermaid
flowchart LR
  subgraph CRON["crontab"]
    direction TB
    J1["floor<br/>every 5 minutes"]
    J2["votes-sitting, every 5 minutes<br/>votes, every hour"]
    J3["history<br/>1:10 a.m., 50 minutes a night"]
    J4["daily<br/>5:00 a.m."]
    J5["portraits<br/>Sundays, 6:00 a.m."]
    J6["ucdp<br/>Mondays, 7:00 a.m."]
  end
  J1 --> S1["live.house.gov floor<br/>senate.gov floor schedule<br/>docs.house.gov bills this week"]
  J2 --> S2["clerk.house.gov roll calls<br/>senate.gov roll calls"]
  J3 --> S3["Past Congresses: GovInfo, the Clerk,<br/>the Senate, then Voteview"]
  J4 --> S4["GovInfo bill status zips"]
  J4 --> CL["fetch_sources.sh<br/>git clones and the FIPS file"]
  J5 --> S5["unitedstates/images<br/>Wikidata and Commons"]
  J6 --> S6["ucdp.uu.se downloads<br/>conflicts, parties, events"]
  S1 & S2 & S3 & S4 & S5 & S6 --> FE["sbm_data/fetch.py<br/>asks only what changed"]
  FE --> AR[("data/archive<br/>every raw file")]
  FE --> LOG[("fetch_log<br/>every request")]
  FE --> LD["Loaders<br/>sbm_data/loaders/"]
  CL --> BD["build_db.py"] --> LD
  LD --> PR[("public_record")]
  PR --> EV["events.detect"] --> FEED[("editorial.event<br/>the feed")]
```

| Loader | Source | Tables it fills |
|---|---|---|
| `floor.py` | live.house.gov, senate.gov, docs.house.gov | `floor_day`, `floor_action`, `schedule_item` |
| `roll_calls.py` | The House Clerk, the Senate | `vote_event`, `vote_position` |
| `voteview.py` | Voteview, for the House before 2003 and the Senate before 1989 | `vote_event`, `vote_position` |
| `govinfo_bills.py` | GovInfo bill status, 2003 on | `bill`, `bill_action`, `bill_cosponsor` |
| `congress_legislators.py` | unitedstates/congress-legislators | `person`, `term`, `committee`, `committee_membership`, `contact`, `social_account` |
| `openstates_people.py` | Open States | State legislators, governors, mayors: `jurisdiction`, `body`, `person`, `term` |
| `geo.py` | kjhealy FIPS codes | Counties in `jurisdiction` |
| `congress_photos.py`, `commons_portraits.py` | unitedstates/images, Wikidata, Commons | `portrait`, linked and never copied |
| `federal_structure.py`, `territories.py` | Kept by hand in the code | `congress`, `body`, `court_coverage`, the justices |
| `congress_watch.py` | Our congress-watch project | The 120th Congress, until the official lists name it |
| `ucdp.py` | UCDP (CC BY 4.0), with flags from flag-icons (MIT) | `armed_conflict`, `armed_conflict_year`, `conflict_party`, `conflict_event` |

In the floor, votes and history jobs, a source that refuses or doesn't answer ends only its own part of the run, and the
next run asks again. Once it has refused every request for longer than its limit (three hours, or a day for history),
the run fails. The other loaders have no such allowance: a failed download fails its step, and `daily.sh` stops at the
first step that fails, so the steps after it wait for the next morning. That includes its own detect step, for what the
build and the bills wrote; every other collect run still finds the events for what it changed.

## 3. From tables to pages

The judgments are SQL views, so nothing in Python or the website works them out a second time.

```mermaid
flowchart LR
  subgraph T["public_record tables"]
    direction TB
    TB1["bill, bill_action"]
    TV["vote_event, vote_position"]
    TP["term"]
    TF["floor_day, floor_action"]
  end
  SP[("editorial.stated_position")]
  TB1 --> V1["bill_status<br/>how far a bill has got"]
  TV & TP --> V2["party_line_vote,<br/>votes_with_party"]
  TP --> V3["member_service"]
  TF --> V4["chamber_status"]
  TV & SP --> V5["said_not_voted"]
  V1 --> PB["Bills, topics, For you,<br/>the White House"]
  V2 & V3 & V5 --> PM["Member pages"]
  V2 --> PV["Vote pages"]
  TV --> PW["The World desk<br/>treaty and ambassador votes"]
  V1 & V4 --> PL["The front page, the Floor"]
  FEED[("editorial.event")] --> PH["Front page feed"]
```

## 4. What our people write

Nothing an agent or a script proposes reaches the site until a named person approves it. A command that records a
person's part (proposing, approving, adding a passage, opening a topic, publishing) takes their name from `SBM_EDITOR`;
`writers.py` and `articles.py store` need none. An episode, article or lesson is a row in `media_item` plus its own
table, and it stays a draft until a named editor gives it a published date.

```mermaid
flowchart LR
  subgraph POS["Stated positions"]
    direction LR
    A1["positions.py propose<br/>quote and source link"] --> A2[("review_item")] --> A3["A named reviewer approves"] --> A4[("stated_position")]
  end
  subgraph TOP["Topics"]
    direction LR
    B1["topics.py open, add, date"] --> B2[("topic, topic_bill")] --> B3["Topic pages,<br/>the War Monitor"]
  end
  subgraph ART["Articles"]
    direction LR
    C1["writers.py sheet<br/>one roll call's facts"] --> C2["A writer agent<br/>one of ten voices"] --> C3["writers.py check<br/>plain code, fails closed"] --> C4["articles.py store"] --> C6[("article<br/>a draft until published")] --> C5["A named editor publishes"]
    C7["Drafts #117, #118:<br/>post in one step, an hourly job"] -.-> C4
  end
  subgraph LES["Lessons"]
    direction LR
    D1["lessons.py passage<br/>word for word from a saved copy"] --> D2[("passage")] --> D3["A lesson writer"] --> D4["The check"] --> D6[("lesson<br/>a draft until published")] --> D5["A named editor publishes"]
  end
  subgraph EPI["Episodes"]
    direction LR
    E1["episodes.py draft"] --> E2["episodes.py source<br/>the documents it shows"] --> E4[("episode, episode_source<br/>a draft until published")] --> E3["episodes.py publish<br/>once the video is up"]
  end
  A4 --> SNV["said_not_voted<br/>on member pages"]
  C5 --> SITE1["Article pages"]
  D5 --> SITE2["Explainers"]
  E3 --> SITE3["Show pages"]
```

Since Dec. 21 the plan is for articles to become lists of the important facts, without writer prose. That change is
planned and not built.

## 5. Shows and video

```mermaid
flowchart TB
  DB[("The record")] --> RD["rundown.py<br/>an episode's prep sheet"]
  DB --> BCP["/broadcast pages<br/>the on-air graphics"]
  BCP --> OS["obs_setup.py<br/>writes the OBS scenes"] --> PF["preflight.py<br/>checks before recording"] --> OBS["OBS on the Mac"]
  RD -.->|"a person writes the cues by hand"| CUE["The cue file<br/>becs's own JSON"]
  subgraph BECS["becs, the co-host"]
    direction LR
    CUE --> RB["The rulebook<br/>a figure needs a source"] --> TK["A take<br/>Kokoro voice, one file a line"] --> RN["render<br/>headless Chrome and ffmpeg"]
    CARDS["scripts/cards.py<br/>six questions as cards"] --> ASK["becs ask<br/>answers from a card"]
    LV["becs live<br/>one fixed card for now"]
  end
  OBS --> MP4["The video file"]
  RN --> MP4
  MP4 --> UP["The uploader, teach-video<br/>uploads only"] --> YT["YouTube<br/>@shiningbeaconmedia"]
  YT --> PL["The show's playlist<br/>added in Studio by hand"]
  YT --> EP["episodes.py publish<br/>with the video's id"] --> SP["/shows/:id"]
  YT -- "the thumbnail, linked from i.ytimg.com<br/>by the reader's browser, never copied" --> SP
  SP -.-> WW["The watch window<br/>designed, not built"]
```

becs asks the record through `scripts/cards.py` and never opens the database. A card with no source link is refused.
`becs live` answers every question with one fixed card for now. `rundown.py` writes a prep sheet for a person; no SBM
code writes becs's cues.

A show page lists the latest episode and up to twelve before it, each as its YouTube thumbnail. The reader's browser
loads the picture from YouTube with no referrer; nothing is copied to our servers.

## 6. Readers and staff

The `reader` schema belongs to the website alone. The collectors never touch it.

```mermaid
flowchart LR
  R["A reader"] --> SU["Sign up<br/>email and password"] --> AU[("app_user, session")]
  R --> PK["Add a passkey"] --> PKT[("passkey")]
  R --> ADR["An address"] --> GEO["Census geocoder<br/>the address is kept nowhere"] --> LOC[("user_location<br/>district ids only")]
  LOC --> MY["My reps, For you"]
  R --> FOL["Follows and alert choices<br/>from the six kinds in alerts.ts"] --> FT[("follow, alert_pref")]
  FEED[("editorial.event")] -.-> AL["Matching events to follows<br/>not built"]
  FT -.-> AL
  AL -.-> MAIL["Mail<br/>MAIL_DELIVERY is console,<br/>so nothing is sent yet"]
  LIVE["live.house.gov, senate.gov,<br/>C-SPAN"] -- "linked, each opened on its own site" --> CAP["Capitol live"]
  CHS[("chamber_status, floor_action")] --> CAP
  subgraph STAFF["Staff address only"]
    ADM["/admin<br/>names in ADMIN_STAFF"]
  end
  PRR[("public_record, fetch_log,<br/>review_item")] -- "reads, never writes" --> ADM
```

## 7. Designs to pages

```mermaid
flowchart LR
  CV["Four design canvases<br/>411 boards on 29 pages,<br/>as the wiki's snapshots hold them"] --> SN["Snapshots<br/>docs/wiki/canvases/"] --> DW["design_wiki.py write"] --> WP["The Design pages<br/>on this wiki"]
  CV --> BB["docs/BUILD_BRIEF.md<br/>which board each route follows"] --> BLD["A page built to its board"] --> PRV["Reviewed, then merged"] --> DEP["Deployed to Fly"]
  GAP["planning_docs: the gap list<br/>boards against the site"] -.-> BLD
```

## 8. Sources not connected yet

These tables exist and stay empty until a loader fills them. The keys for four of the sources are already named in
`.env.example`. State bills and votes would go into the same `bill` and `vote_event` tables as Congress's, keyed by
chamber.

```mermaid
flowchart LR
  CG["Congress.gov API<br/>key named"] -.-> NOM[("nomination")] -.-> W1["World desk: pending<br/>nominations and vacant posts"]
  FR["Federal Register,<br/>whitehouse.gov"] -.-> EA[("executive_action,<br/>agency_rule")] -.-> W2["White House pages"]
  CLN["CourtListener<br/>key named"] -.-> CC[("court_case, case_vote")] -.-> W3["Courts pages"]
  FEC["OpenFEC<br/>key named"] -.-> FS[("finance_summary")] -.-> W4["Money"]
  OSA["Open States API<br/>key named"] -.-> SB[("bill, vote_event<br/>for state chambers")] -.-> W5["Statehouses"]
  EL["State election offices,<br/>results services"] -.-> ELT[("election")] -.-> W6["Elections"]
  SOC["Bluesky, Mastodon, X"] -.-> SPO[("social_post")] -.-> W7["Members' posts"]
```

The World desk plan, approved on Dec. 26, makes nominations the first of these to load.
