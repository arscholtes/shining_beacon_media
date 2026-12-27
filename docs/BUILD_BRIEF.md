# Build brief — Shining Beacon Media (for forge)

**Design canvas (source of truth for every screen):** https://claude.ai/artifact/62XmwwQSMLQFDmrTDRPVau
**Database:** Postgres, named by `SBM_DATABASE_URL` · tables `SCHEMA.md` · definition `db/schema.sql` · coverage `docs/COVERAGE.md`

Each artboard on the canvas is one screen or one reusable component. Link any artboard as
`<canvas url>#artboard-<FileName>` (e.g. `#artboard-Legislature`). Text in [brackets] is a placeholder.

---

## 1. Look & rules (apply everywhere)
- Dark only. Ground `#070B16`, cards `#0D1322`, lines `#1E2842`, text `#E8ECF7`, muted `#9AA6C3`.
- Brand royal blue `#2E5BFF` (buttons), link blue `#9DB2FF`. Wiki uses navy/gold/parchment (`#14204A`, `#C9B57E`, `#EFE6CC`).
- **Votes are never party colors:** yea `#4F7BFF`, nay `#F28C38`, not voting `#3A4462`. Party colors (D `#3D6DF2`, R `#E04848`, I `#9A7BF0`) only in the seat map's "Party" mode and avatar rings.
- Type: Newsreader (headlines), Inter (UI/body), IBM Plex Mono (ids, numbers, kickers).
- Motion: headline "quill" reveal, staggered section rise, vote bars fill from the left, seats pop into place, live dots pulse. All disabled under `prefers-reduced-motion`.
- Branch pages are framed as Article I / II / III. Home carries the Article I §5 yeas-and-nays quote.
- **Portraits of officials are linked, never stored, and only from sources whose terms allow it** — GPO's public-domain official photos and Wikimedia Commons files with their licence, each shown with its credit (`public_record.person_portrait`); otherwise the initials avatar. `person.image_url` stays empty.
- **Sample vs. real:** never attach sample votes, flips or quotes to a real person. Real data only where it exists in the DB; otherwise placeholders.
- "Said" positions must be public and sourced (`stated_position.source_url` is NOT NULL).
- Accessibility: real buttons/links, 44px targets, 4.5:1 contrast, labels on inputs.

## 2. Site map (route → artboard)
| Route | Artboard | Notes |
|---|---|---|
| `/` (signed out) | Main | floor-status ticker (in Header), top story, the docket, three explainers, Article I §5 epigraph, latest entries, By branch directory, six shows, find your representatives, Wiki feature, sources |
| `/you` | ForYou | reader's delegation strip, Everything/Federal/State/Local feed |
| `/floor` | Legislature | chamber tabs (U.S. House, U.S. Senate, state chambers), **seat map = navigation**, list view option, color by party/vote/said≠voted, calendar, bill tracker |
| `/floor` + seat click | MemberModal | near-full-screen modal; prev/next seat; stances; activity feed of EntryCards |
| `/members/:id` | Profile | record table, stances over time, flips, coverage |
| `/bills/:id` | Bill | progress, short version, said vs voted, every action, StatusTracker |
| `/votes/:id` | (none yet) | one decided roll call; EntryCard vote cards link here |
| `/votes/:id/preview` | VotePreview | live whip count vs threshold, undecided members |
| `/committees/:id` | Committee | |
| `/white-house` | Executive | veto watch, executive action tracker, nominations pipeline |
| `/white-house/cabinet` | Cabinet | cabinet "table" seats → department panel; pending nominations with hover trackers |
| `/white-house/actions/:id` | ExecAction | |
| `/rules` | Rules | open comment periods |
| `/courts` | Courts | 9-seat bench graphic, docket, laws in court |
| `/courts/cases/:id` | CaseDetail | ruling, who joined what, argument audio, Congress reaction |
| `/courts/justices/:id` | Justice | |
| `/courts/federal` | Judiciary | 13 circuits (reader's circuit highlighted), judicial nominations |
| `/statehouse` | Statehouse | state picker, chambers, bills, city & county |
| `/watch` · `/watch/:id` | Watch · Episode | Yea or Nay series by branch; **Bill Breakdown** is a segment; chapters, transcript, reader poll |
| `/wiki` · `/wiki/:slug` | Wiki · WikiArticle | **The Congressional Wiki** — historic archive 1789–today, own seal (WikiLogo) |
| `/explainers` | Explainers | course + glossary |
| `/search` | Search | typed results, top match |
| `/calendar` | Calendar | week grid, filter by branch/level, .ics |
| `/money` | Money | follow-the-money on a vote, member fundraising, election calendar, outside spending |
| `/my-reps` | MyReps | |
| `/settings` | Settings | profile, **location → districts**, alerts matrix, follows, feed, privacy |
| `/about` | About | mission, standards (draft), corrections log, funding, contact |
| `/sources` · `/entries` | Sources · EntryTypes | sources and methods; every entry type |
| mobile | Mobile, MobileFloor | bottom tabs; seat map + bottom-sheet member |

## 3. Shared components (build these first)
- **Header** — nav, account, search, and the **floor-status ticker** (rotates every 4.5s, "All schedules" expands a grid; items can be flagged PROJECTED).
- **Footer** — newsletter signup + link columns.
- **EntryCard** — one card frame, 9 kinds: `video, article, vote, flip, statement, bill, social, event, money` (see artboard EntryTypes). Used by MemberModal, Profile, ForYou, Committee, ExecAction, CaseDetail…
- **StatusTracker** — "pizza tracker" popover; kinds `bill (7 steps), statebill (6), eo (5), case (5), nomination (5)`. Shows on hover/focus/tap of any status chip.
- **Seat map** — hemicycle layout algorithm lives in Legislature's script (`layout()`): rows of radii, seats per row ∝ radius, sorted by angle. Reused by VotePreview and MobileFloor; Courts uses a 9-seat arc; Cabinet an ellipse.
  On `/floor` the House and Senate sit state by state in the order the states joined the Union (`stateOrder`), each
  seat marked with its state's initials, the delegates after the states; a statehouse chamber sits by party (`seatOrder`).
- **MemberModal**, **NutriDexAd** (banner/box).
- **Notifications** — EmailAlerts (15 templates), TextAlerts (SMS, rich card, push). Event types are seeded in the `event_type` table.

## 4. How it fits together
- Everything is an **entity** (person, bill, vote, executive action, case, nomination, rule, committee, jurisdiction) that can be **followed**. Follows + the reader's districts drive the For You feed and the alerts.
- **Location → districts:** an address/ZIP resolves to jurisdiction ids (congressional district, state upper/lower district, county, place, school district) stored in `user_location`. Those ids find "your reps" through `term.jurisdiction_id` and `term.status='current'`.
- **Said ≠ voted:** `stated_position` (sourced quote/post before the vote) is compared with `vote_position` for the same `vote_event`. A mismatch creates a `flip` EntryCard and fires the `said_not_voted` alert.
- **Status trackers** read `status_step` on bill / executive_action / court_case / nomination.
- **Our content** (`media_item`, segment = 'Bill Breakdown') links to entities through `media_link`, so episodes and articles show up on the bill, the member and the modal.
- **Wiki** = `wiki_entry` over any entity, with editor-reviewed `wiki_revision`s.

## 5. Data to gather (priority order)
1. **Bills, actions, cosponsors (Congress)** — api.congress.gov (free key) → `bill`, `bill_action`, `bill_cosponsor`.
2. **Roll calls + member positions** — current: Congress.gov / House Clerk & Senate XML; historic (1789–): Voteview CSVs → `vote_event`, `vote_position`. Powers the Vote Board, seat-map vote mode, Profile, Wiki.
3. **District lookup** — Census Geocoder (address → congressional + state legislative districts, county, place); ZIP fallback = HUD/Census ZCTA crosswalks. Powers My reps, For You, Settings.
4. **State bills & votes** — Open States API v3 (free key) or bulk → same tables, `body_id` = state chamber.
5. **Floor schedules** — House majority leader weekly schedule, Senate floor schedule & Executive Calendar, state legislature calendars → ticker, Calendar, VotePreview. Mark anything inferred from reporting as PROJECTED.
6. **Executive actions & rules** — Federal Register API (no key) → `executive_action`, `agency_rule` (comment deadlines from Regulations.gov).
7. **Nominations** — Congress.gov nominations endpoint → `nomination`.
8. **Courts** — Supreme Court docket & opinions (supremecourt.gov, CourtListener token) → `court_case`, `case_vote`; FJC judges CSV for every federal judge; judicial vacancies from uscourts.gov.
9. **Campaign money** — FEC API (free key) → `finance_summary`; outside spending from FEC independent expenditures.
10. **Elections** — state election offices / Google Civic-style sources for dates & registration deadlines → `election`.
11. **Social posts** — official/campaign accounts are already in `social_account` (4,794); collect posts per each platform's terms → `social_post`; keep deletions with `deleted_at` + archive URL.
12. **Stated positions** — editorial: reporters + social posts, always with `source_url`.
13. **Local officials** — city councils, county boards, school boards: no complete free source; start with Indiana / Hamilton County / Carmel by hand, expand by reader requests.
14. **Territorial legislators** (GU, VI, AS, MP) — hand-collected from each legislature's site.
15. **120th Congress** — re-run with congress-watch once the 10 uncalled races are called; swap `S-ST-name`/`H-ST-N` ids for Bioguide ids in January.

## 6. Suggested build order
1. App shell: Header (with ticker), Footer, theme tokens, motion utilities.
2. Read-only Floor: seat map from the DB's 120th Congress terms + MemberModal + Profile (no votes yet).
3. Ingest bills + roll calls → Bill page, Vote Board, seat-map vote mode, StatusTracker.
4. District lookup → My reps → For You.
5. Accounts, follows, alert prefs → email/text/push templates.
6. Executive, Courts, Statehouse, Money, Calendar, Search.
7. Wiki (historic roll calls), Watch/Episode, Explainers, About.

## 7. Version 2 (Nov. 24, 2026): shows, live states, broadcast kit

The canvas now has pages. **Website** holds every v1 frame, restyled. **Shows**, **Brand and system**, **Sign-in, onboarding, errors** and eight **Broadcast** pages are new. Where this section and sections 1 to 6 disagree, this section wins.

### 7.1 What changed everywhere

- `Header` and `Footer` were rebuilt. Header props: `active` (home, floor, wh, courts, statehouse, shows, wiki, explainers; old values still map) and `onAir` (boolean: turns on the ON AIR pill and the live logo). The Shows button opens a panel listing all six shows.
- New shared components: `Logo` (`size`, `live`), `ShowLockup` (`show`, `size`, `layout`, `emblem`), `Epigraph` (`cite`, `text`, `gloss`), `ShowPromo` (`show`).
- Type: Libre Caslon Display joins Newsreader, Inter and IBM Plex Mono. Every `h1` is Caslon Display at weight 400. Each show adds one display face, loaded only on show pages and stream graphics.
- Every page closes with the founding text behind it (`Epigraph`). The page-to-clause table is `CLAUSES` in the design generator; copy the text from the artboards, it has been checked against the documents.
- Scrollbars are royal blue on navy everywhere (`scrollbar-color: #2E5BFF #0A1020`), gold on the Congressional Wiki pages.
- Votes are still blue (#4F7BFF) and orange (#F28C38) and never party colors. The ON AIR lamp is gilt (#E8D9A8), never red.

### 7.2 New routes

| Route | Artboard |
|---|---|
| /shows | Watch |
| /shows/yea-or-nay | ShowYeaOrNay |
| /shows/the-whip-count | ShowWhipCount |
| /shows/faithfully-executed | ShowFaithfullyExecuted |
| /shows/so-ordered | ShowSoOrdered |
| /shows/the-several-states | ShowSeveralStates |
| /shows/in-congress-assembled | ShowInCongressAssembled |
| /live | Live |
| /capitol-live | CapitolLive |
| /sign-in | SignIn |
| /start | Onboarding |
| 404 | NotFound |
| mobile | MobileShows, MobileLive |

### 7.3 The slate (slots are proposals, Eastern Time)

| Show | Covers | Proposed slot | Accent | Display face | Founding text |
|---|---|---|---|---|---|
| Yea or Nay | One bill per episode; Bill Breakdown is a segment | Tue (House) and Thu (Senate), 7 PM | #4F7BFF + #F28C38 | Libre Caslon Display | Art. I §5, yeas and nays |
| The Whip Count | Vote nights, live | Mon 7 PM, and live on major votes | #56E0C2 | Barlow Condensed | Art. I §5, quorum |
| Faithfully Executed | White House and agencies | Wed 7 PM | #E6EAF4 | Pinyon Script + Caslon | Art. II §3 |
| So Ordered | The courts | Fri noon, and opinion days | #E2B654 | Cinzel | Art. III §2 |
| The Several States | Statehouses, local, territories | Sat 10 AM | #B49CFF | Besley | Amendment X |
| In Congress Assembled | History, from the Congressional Wiki | First Sunday, 6 PM | #EADFC0 | Old Standard TT | The Declaration |

Segments, taglines and sample episode titles are on each show's artboard and on `ShowIdentities`.

### 7.4 The Whip Count has two modes

Prime runs from 7 PM. **After Hours** takes over after 9:00 PM ET on vote nights (pink #FF7AB6, neon sign instead of the lamp, its own segments: Quorum Call, Floor Bingo, Vote-a-Rama, The Cloakroom, Unanimous Consent, Motion to Adjourn). The show page switches by the clock (21:00 to 03:00 America/New_York) and has a `mode` prop (auto, prime, late) to force it. Rule for both modes: the tally stays on screen and stays sourced; After Hours jokes are about the process and are never invented about a person.

### 7.5 Live states (what to switch on, and when)

| Class or prop | Where | On while |
|---|---|---|
| `Logo live` | masthead, idents | any roll call is open, or any show is on air |
| `.sb-sheen` | status strip, vote bars | that roll call is open |
| `.sb-beam` | the one live card on a page | its vote or broadcast is live |
| `.sb-run` + lamp | tracker step | the item is in that step now |
| `.sb-twinkle` | seats | a member's vote has just been recorded |
| `.sb-lampbox` | ON AIR | a show is live |
| `.sb-neon` | After Hours sign | After Hours mode is on |

All loops stop under `prefers-reduced-motion`; the lamp, label and color carry the state. Data this needs: `vote_event` with a status (scheduled, open, closed) and open and close times, and a `broadcast` record (show, mode, status, started_at). See the `LiveStates` artboard for each one idle and live.

### 7.6 Capitol live feeds

The canvas cannot hold embedded players, so `CapitolLive` shows labelled frames. For the build:

- C-SPAN, C-SPAN2, C-SPAN3: c-span.org. C-SPAN streams House and Senate floor proceedings free; the full channel simulcasts ask for a TV-provider sign-in. Program pages offer an embed code.
- House floor, official: https://live.house.gov/ (also on the Clerk's YouTube channel).
- Senate floor, official: the floor webcast on senate.gov.
- Check C-SPAN's current terms before embedding. Its published policy treats House and Senate floor video as public domain, but not special sessions (Speaker elections, State of the Union, joint sessions). This is a pointer, not legal advice.

### 7.7 Photographs (all public domain, from Wikimedia Commons, already uploaded to the canvas)

| Key | Commons file | Credit |
|---|---|---|
| capitol | United States Capitol west front edit2.jpg | Architect of the Capitol |
| whitehouse | North Façade White House.JPG | Nishkid64, released to the public domain |
| scotus | Supreme Court Front Dusk.jpg | Noclip, released to the public domain |
| constitution | Constitution We the People.jpg | National Archives |
| lincoln | Lincoln statue, east view, detail. Mark Schara, photographer; 4 April 1995 (HABS DC,WASH,462-210) | Historic American Buildings Survey, Library of Congress |

The Capitol photo is in the broadcast scenes as `web/public/broadcast/capitol.jpg`: the Commons original, 2953 by 1529, re-saved at JPEG quality 85.

The Lincoln statue is the site's backdrop (`web/public/lincoln.jpg`, cropped to drop the film border): it sits behind every page and stays put while the page scrolls. Each section tab draws its own photo in its own tint instead, with its accent under the tab and on its section rules (`web/lib/backdrops.ts`, photos in `web/public/backdrops/`, Commons's 1920-wide copies re-saved 1600 wide at quality 85); Home, the Congressional Wiki and every page outside a tab keep Lincoln. A line above the footer credits the photo behind the page. Each show tints its picture with CSS (grayscale, then a color-blend layer); So Ordered keeps the dusk photo in color. Re-download the originals from Commons for production rather than exporting from the canvas. No photographs of people are used anywhere.

### 7.8 3D overlay pieces (CSS only, no video)

Classes start with `sb3-`: medallion (a two-faced coin, 10 s a turn), prism (the three branches, a third of a turn then rest), cube (segment names), orbit (thirteen stars around the logo), drum (rolling counter digits), flip (lower third), sway (glass panels). Reflections use `-webkit-box-reflect`, which works in Chromium and Safari and therefore in an OBS browser source; Firefox simply shows no reflection. All of them are on the `Stream3D` artboard.

### 7.9 Broadcast kit

Seven sets of eleven scenes, named `Stream{Code}{Scene}`. Codes: Yon, Whip, WhipLate, Exec, Court, States, Hist. Scenes: Open, Soon, Set, Host, Desk, Guest, Sig, Break, End, Thumb (1280×720), Short (1080×1920). The rest are 1920×1080, meant as browser sources at 30 frames a second. `Set` is the plate that sits under the keyed webcam. `Set`, `Host`, `Desk`, `Guest` and `Short` have a `guides` prop; turn it off for air. Shared sheets: `StreamSystem` (frame, lower thirds, run of show), `Stream3D`, `StreamIdent`, `StreamAlerts`.

### 7.10 Data to add

`show` (slug, name, accent, slot), `show_segment` (show, order, name, minutes), `episode` (extends `media_item`: show, edition or mode, air date, runtime), `episode_source` (episode, order, publisher, title, url), `broadcast` (show, mode, status, started_at, ended_at), `poll` and `poll_response` for Your Call. Seed `show` and `show_segment` from 7.3 and the artboards.

### 7.11 Status of the designs

- Tallies, the countdown and the bingo marks are simulations and are labelled so on screen. Real counts come from the Clerk's feed.
- Anything in [brackets] is a placeholder. Dates that appear without brackets (Dec. 11 funding deadline, Jan. 3 convening, Indiana's Jan. 25 and Apr. 29 dates, the 1964 roll calls, statehood years) are real.
- Artboard logic was parsed and run with default props, and every link and import resolves, but nothing was rendered in a browser during the design pass. Expect to adjust page heights and spacing by eye.
