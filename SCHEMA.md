# Schema

One Postgres database, three schemas. `db/schema.sql` is the definition. It is applied on
connect when its checksum differs from the one last applied (`schema_applied`), never otherwise; this file says what each table is for and who owns it. Change both in the
same PR.

One other app reads this database: becs, the co-host, through `scripts/cards.py` and never by
opening the database itself. Each table and view it reads says "Read by becs", and those only
gain columns.

Dates are stored as ISO text (`YYYY-MM-DD`), as the sources give them. Some sources give
only a year.

## public_record — rebuildable

Everything here comes from a public source and can be loaded again from that source.
Written only by the loaders in `sbm_data/loaders/`. Each loader upserts by the key shown,
so running the build again rewrites nothing that has not changed.

| Table | Key | What it holds | Written by |
|---|---|---|---|
| `source` | `id` | Each dataset we load, with its link and licence, and the citation its publisher asks for where it asks for one (`citation`: UCDP's, read from its downloads page on every run, so a new release's citation replaces the old). Read by becs. | every loader |
| `fetch_log` | `id` | Every request the fetch layer made: address (keys removed), result, size, checksum, where the raw file is kept, when a loader finished reading it, and which earlier download it repeats. Read by becs. | `sbm_data/fetch.py` |
| `job_run` | `id` | Each run of a scheduled job: its name, when it started and finished, whether it succeeded or failed, and for a failure its exit status and the end of what it printed, or, for a run that exited cleanly but whose check (`sbm_data/checks.py`) found its work not done, `ran, but` and what it missed. A row with no result is a run still going, or one that was killed. A run that finds the last one still going writes no row, except the morning job, which records that as a failure. Unlike the rest of this schema it cannot be loaded again from a source: a rebuilt store starts with no runs. Read by the hosting watch, which asks when each job last succeeded, so it only gains columns. | `sbm_data/jobs.py` |
| `jurisdiction` | `id` (Open Civic Data division id) | Country, states, DC, territories, counties, districts, cities. A state's `admitted` is the day it joined the Union as Table 1 of CRS report R47747 gives it (for the 13 original states, the day each ratified the Constitution); DC, the territories and every other jurisdiction have none. The floor's seat map seats members state by state in that order. Read by becs. | geo, congress_legislators, openstates_people |
| `body` | `id` | Chambers, departments, courts, city governments. Read by becs. | federal_structure, territories, openstates_people |
| `congress` | `number` | Congresses 1 to 120 with start and end dates | federal_structure |
| `person` | `id` (ours; never changes) | Everyone who holds or held an office we cover. A person a source stops listing keeps their row and ids, and the build counts them. The one person row a build removes is a placeholder the roster made for a member-elect, once it finds them already held under another id. Read by becs. | congress_legislators, congress_watch, openstates_people, federal_structure |
| `person_identifier` | scheme, value | Every id an outside source uses for a person: Bioguide, Senate (`lis`), GovTrack, FEC, ICPSR, Open States and others. The only place such an id is stored. | congress_legislators, congress_watch, openstates_people |
| `portrait` | person, source, file | Each portrait a source gives for a person, linked from the source and never copied: where a page links it, the page its credit links to, and the licence and author as the source gives them, with whether attribution is required. Official photos come from unitedstates/images (GPO's Member Guide, public domain on GPO's word); others from Wikimedia Commons, found through Wikidata's image property by Bioguide id, each with its own licence. A president or justice with no Bioguide id is matched to the Wikidata item holding the same office from the same start day as their term, and only when exactly one item does; Wikidata never decides who holds an office. A source that stops giving an image loses its row. | congress_photos, commons_portraits |
| `term` | person, body, office, jurisdiction, district, start date, end date | One stint in an office. A member of Congress's party is spelled as the legislator files spell it (`Democrat`, `Republican`, `Independent`), members-elect included. A build removes a term its source no longer gives, with its `term_congress` rows; a corrected date is therefore one term, not two. Read by becs. | same |
| `term_congress` | term, congress | Which Congresses a federal term overlapped | congress_legislators, congress_watch |
| `contact` | person, kind, value, note | Office phone, website, address, email, with the source that gave it. A build removes a contact its source no longer gives, and any contact no source gives. | congress_legislators, openstates_people |
| `social_account` | person, platform, handle | Accounts we list for a person. A build removes an account its source no longer lists, unless a stored post points at it. | congress_legislators, openstates_people |
| `social_post` | `id` (`platform:post_id`) | Posts from those accounts. A post its author deleted is removed. | not yet loaded |
| `committee`, `committee_membership` | `id`; committee, person | Committees and who sits on them. A build removes a seat the committee's source no longer lists. | congress_legislators, openstates_people |
| `bill` | `id` (`us-119-hr-1`) | Federal bills and resolutions. `title` is the title GovInfo gives the bill today, and it is the bill's name everywhere. `short_title` is the short title it was introduced under and does not change. When a bill's text is replaced, as with a funding bill, the two differ, and `short_title` is shown only as the name it was introduced under. Two titles that match once lower-cased and cut down to the letters a–z and digits 0–9, as when one has a curly apostrophe, a dash, a capital or a space the other doesn't, are the same name, and the bill shows only `title`. Any other character is dropped too, so an accented letter is not compared. Read by becs. | govinfo_bills |
| `bill_status` (view) | bill | How far a bill has got, in five steps, worked out from the action codes in its history. The only place this is decided. Read by becs. | — |
| `party_line_vote` (view) | roll call, person | Whether a member's yea or nay matched the side most of their party took on one roll call. Republicans and Democrats only; votes where the party split evenly are left out. The one place a party-line vote is decided. Each party's side comes from `party_side`. | — |
| `party_side` (materialized view) | roll call, party | The side most of each party took on each roll call: yea, nay, or none when evenly split. Stored because working it out reads every member vote (about 29 s); `sbm_data.db.refresh_judgments` refreshes it, without blocking readers, after any load that writes votes or terms. Until then a new vote is missing from `party_line_vote`, never shown with a wrong side. | — |
| `votes_with_party` (view) | person, Congress | How often a member voted with their party: the rows of `party_line_vote`, counted. | — |
| `vote_participation` (view) | person, chamber, Congress | How many of the roll calls that list a member they answered. Every answer but Not Voting counts, a candidate's name in an election for Speaker included; a paired or announced position (Paired Yea, Paired Nay, Announced Yea, Announced Nay) does not, since the chambers counted those members as not voting. | — |
| `member_service` (view) | person, chamber | For each sitting member of Congress: the start of their unbroken service in that chamber (a gap of a month or less between terms is not a break), the year of their next election, and once its results are in, whether they were re-elected, are leaving, or the race is uncalled. Nothing is said of the result for delegates and the Resident Commissioner, whose races the roster does not cover. Read by becs. | — |
| `bill_action` | bill, `action_key` (hash of the action's fields) | Each step in a bill's history, with the source's action code and the roll-call link when there was a recorded vote. Read by becs. | govinfo_bills |
| `bill_cosponsor` | bill, person | Cosponsors, with date, whether original, and withdrawal date. Read by becs. | govinfo_bills |
| `vote_event` | `id` (`us-119-1-h-31`: Congress, session, chamber, roll number; before 1989, `us-95-h-v2`: Congress, chamber, Voteview's number) | One roll call: question, the source's own result, totals, the bill it was on when it was on one. `named_bill` is that bill's id as the vote's file names it, whether or not we store the bill; `bill_id` is set from it once the bill is stored. An election (the Speaker) from the chambers' files has no yea or nay totals. A vote from Voteview (`source_id` `voteview`) has its totals counted from its member rows, not the chamber's tally, and no result where Voteview has none. When a source's own totals differ from its member rows, `yea`, `nay`, `present` and `not_voting` count the rows and `stated_totals` keeps the source's totals as it states them; it is empty when they agree. `source_note` holds the source's own words about the vote, such as the Senate's "Vote data is unavailable due to secret session.", whose vote is kept with no totals and no member rows. Read by becs. | roll_calls, voteview |
| `vote_position` | vote, person | What each member answered, in the source's word: Yea, Aye, Nay, No, Present, Not Voting, or a candidate's name. Voteview's codes are stored in its own words: Yea, Nay, Present, Not Voting, Paired Yea, Announced Yea, Announced Nay, Paired Nay; totals count the paired and announced as not voting, as the chambers did. Read by becs. | roll_calls, voteview |
| `vote_listed_voter` | vote, scheme, value | A voter a source lists whom we hold no person for, kept as printed (the source's id, name, party, state and answer), so the vote stays whole and its totals match the source's. No person is made up for them. | roll_calls, voteview |
| `floor_day` | chamber, time convened | One sitting of the House or Senate: convened, adjourned (empty while sitting), next convening, whether that is pro forma | floor |
| `floor_action` | chamber, the source's action id | What happened on the floor today. The House's in the Clerk's words, with the bill when it names one. The Senate's from its Press Gallery's floor log (`source_id` `senate-floor-log`): one row per line that opens with a time, in the Gallery's words without the time, numbered from the day's first line (`168598-000`: the post's id, then the line). A line whose time cannot be read exactly ("10;43 a.m.", or no a.m. or p.m.) is kept whole with no `acted_at` and waits in the review queue as a `floor_log_time` note. | floor |
| `schedule_item` | chamber, the House's item id | A measure the House listed for a week, with when it was added and removed. `gone_from_file` marks a removal the House gave no date for. | floor |
| `chamber_status` (view) | chamber | In session or not, and when it returns. The chamber's newest `floor_day` decides, unless the Press Gallery's floor log has timed lines after that day's adjournment: senate.gov records a sitting only once it is over. Then the latest line decides: one saying the Senate stands adjourned, stands in recess, is (now) in recess, has adjourned, adjourned or recessed takes it out at that line's time; any other line means it is sitting, since the first line after the last such one. While the log decides there is no return time, `source_id` is `senate-floor-log`, and `log_at` and `log_said` hold its latest line. Read by the web app. | — |
| `person_portrait` (view) | person | The one portrait a page shows: the official photo when there is one, otherwise the first Commons image by file name. An image whose source gives no licence is never shown; it waits in the review queue as a `portrait_no_license` note. | — |
| `executive_action`, `agency_rule`, `nomination` | `id` | Orders, rules, nominations | not yet loaded |
| `court_coverage` | court, jurisdiction | Which states each federal court covers | federal_structure |
| `court_case`, `case_vote`, `case_link` | `id` | Court cases and how each judge voted | not yet loaded |
| `election`, `finance_summary` | `id`; none yet | Election dates; campaign money totals | not yet loaded |
| `armed_conflict` | `id` (UCDP's `conflict_id`) | A state-based armed conflict, a government on at least one side, as UCDP's yearly UCDP/PRIO Armed Conflict Dataset describes it: its `location` (the country or countries whose government has a primary claim to what is fought over, which the codebook says is "not necessarily the geographical location of the conflict"), over what (`incompatibility`: 1 territory, 2 government, 3 both), the territory fought over, its first battle death (`start_date`), and its Gleditsch–Ward state codes and region, in UCDP's words and codes (codebook 26.1, pp. 6–10). A field that differs between a conflict's years fails the load, naming the conflict, since a conflict has one of each. A conflict a newer file no longer lists is removed, with its years and parties. | ucdp |
| `armed_conflict_year` | conflict, year | One year of a conflict: its intensity (UCDP's `intensity_level`: 1 for 25 to 999 battle deaths that year, 2 for 1,000 or more), whether it has caused more than 1,000 battle-related deaths since it began (`cumulative_intensity`), its type that year (1 extrasystemic, 2 interstate, 3 intrastate, 4 internationalized intrastate), when its current episode reached 25 deaths (`start_date2`), and whether the year closes an episode, the next year being inactive (`ep_end`, always 0 in the newest year). A year a newer file no longer lists is removed, with its parties. | ucdp |
| `conflict_party` | conflict, year, side, name | Who fought on each side that year, one row per party in UCDP's own name for it ("Government of Yemen (North Yemen)", "Forces of the Presidential Leadership Council"), from UCDP's dyadic file, which names one armed group per row, so a name with a comma in it stays whole. `role` is `primary` for a warring party and `secondary` for a state UCDP lists in that side's `_2nd` column: a state sending troops to support that side (codebook: "only independent states can be a secondary party"). Where several armed groups share side B, UCDP does not say which of them a secondary state supports. A state can be on both sides of one conflict in one year, as in an interstate war whose alliances shifted. A state's `state_code` is its Gleditsch–Ward number as UCDP gives it, and `flag` names its flag file on the website (`/flags/<flag>.svg`, from flag-icons, MIT); an armed group has neither. A primary government's code is matched to its name by place, since UCDP lists those in the same order. A supporting state's codes are sorted by number and their names alphabetically, so its code comes from UCDP's own pairings instead: an event UCDP places in that country, a list where it is a primary government, or the one code a supporting list has left once every other state it names has a code. A state none of these settles has no code yet, and gets one by itself when a later release settles it. A name given two codes, a supporting list without the code of a state it names, a government list whose names and codes differ in number, and a code the loader's flag table does not hold each fail the load, naming it. A state that no longer exists (Czechoslovakia, South Vietnam) has a code and no flag; one UCDP numbers across a change of name ("Russia (Soviet Union)") has today's flag. A conflict-year's parties are exactly those its newest file names. | ucdp |
| `conflict_event` | `id` (UCDP's event id) | One event from UCDP's Candidate Events Dataset, its monthly preliminary release for the current year: a day of organized violence in one place, with UCDP's type (`type_of_violence`: 1 state-based, 2 non-state, 3 one-sided), conflict and dyad ids and names, the two sides, dates, place and coordinates, deaths by side with best, low and high estimates, the news reports it was coded from (`source_article`), UCDP's own check on it (`code_status`, such as `Clear` or `Check deaths`) and the release it last came from. UCDP revises an event in a later release, so the releases load oldest first and the newest wins. Dates are the day only: UCDP writes every one at midnight, and a time that is not fails the load. | ucdp |
| `official_notice` | `url` | A notice a U.S. government office put in its own RSS feed (White House, War Department, State Department, its embassy in Havana, travel advisories): the title word for word, its day and Eastern time, and the link. Never the notice's text. Loaded by `sbm_data/loaders/official.py` every 15 minutes; its sources' ids start with `official-`. Their `source.url` is the office's own page for readers, not the feed. An office that refuses us for a day is no longer asked, until `collect.py official --again SOURCE` gets an answer; a topic's page says since when, and links the office's page. Read by the web app through `topic_notice`. |

Indexes beyond each natural key serve the lookups the pages and loaders make, each leading with the column
looked up: a member's votes (`vote_position.person_id`), bills, cosponsorships and committees; a chamber's
latest votes and a Congress's votes; a Congress's newest bills; the feed newest first, all of it or one
kind, and the latest roll calls with the undated last; a bill's latest action; the bills at one step (sent to the
President, vetoed); each source's latest fetch. `tests/test_indexes.py` lists them. Measured on the dev store
(Dec. 8, 2026): the front page's latest roll calls 55 ms to 0.5 ms, vetoes 22 ms to 0.7 ms, source health
112 ms to 0.2 ms, the bill tracker 128 ms to 89 ms. Measured on the dev store (Nov. 29, 2026): a 19th-century
member's newest 50 votes went from 4.2 s to 10 ms, a member's participation from 2.3 s to 16 ms.
A member's votes are read from `ix_vote_position_person_vote` alone, which holds the roll call and the
answer beside the member (1.2 GB). The table is stored in roll-call order, so reading it visited a page
per vote: for a member with 18,558 votes, 1.1–2.3 s, against 3 ms from the index.

Raw downloads are kept under `data/archive/<source>/<host>/<path>`, latest copy only; `fetch_log`
records the checksum of every copy that was ever fetched.

Known limits:

- A bill's actions and cosponsors are replaced as a set, so one the source withdraws is removed.
  A bill the source removes entirely is not.
- Floor times are Eastern local time as text, as published. The House day file is undocumented
  and could change or vanish. That its end time is empty while the House sits is assumed, not seen.
- The Senate publishes no weekly schedule file of measures; only its sitting days are loaded.
- The Senate Press Gallery's floor log is typed by hand during the sitting and lags the floor. On Dec 8, 2026 its lines for
  10:00, 10:03 and 10:23 a.m. appeared together at 10:23. Its site's cache kept answering one address with the night
  before's copy for more than 12 minutes after that, so the log is asked for at a new address each time, and a shorter
  copy never takes a line away. Its paragraphs without a time (the announced schedule) and the lists under a line (a
  wrap-up's measures) are not loaded.
- A roll call is fetched once. A correction the House or Senate makes to a vote already loaded
  is not picked up.
- Passing or failing is never worked out from the totals. `vote_event.result` is the source's field.
- A vote held before we store its bill keeps the bill's name in `vote_event.named_bill`, and the first votes run after the bill is stored links it (`bill_id`). GovInfo publishes a bill days after it is introduced.
- From Voteview: before 1989 a vote has no question, result, session or chamber's roll number, and its
  motion is Voteview's description from historical sources. Voteview leaves out quorum calls and
  vacated votes, so the House's 1989–2002 record has none. It codes an election for Speaker as yea
  and nay, and its description says which candidate each stands for. Its own yea and nay counts
  equal the member rows except in the 103rd House (1993–94), whose rules let the delegates vote on
  amendments; there they are kept in `stated_totals`.

- A person's `id` is usually the first id we met them under (a Bioguide id, an ocd-person id,
  or a roster placeholder for a member-elect). It is not updated when they gain other ids.
  Find a person by an outside id through `person_identifier`, never by assuming `id` is one.
- A member-elect becomes the same row as the seated member when the legislator files list
  someone with the same family name in the seat they were elected to. A mismatch creates a
  second person; the January changeover check looks for those.
- `bioguide_previous` holds ids the Bioguide retired. Three have since been given to other
  people, so they are never used to find someone.
- A person who is in both the legislator files and `executive.yaml` keeps the row the
  legislator files wrote.
- `term` has no id in any source. If a source later fills in a missing end date, the term
  appears as a second row. The loaders do not remove rows a source has dropped.
- `bill.plain_summary` and `social_post.context_note` are written by editors, not sources.
  They move to `editorial` when the review queue is built.

## editorial — not rebuildable

Written by people at Shining Beacon Media. No build drops or rewrites these.

| Table | Key | What it holds |
|---|---|---|
| `review_item` | `id` | The review queue: a proposal (from the entry tool or, later, an agent), the page it cites, our saved copy of that page, and who approved or rejected it and when Also the notes on odd parts of the record (kind `source_oddity`): each has a fixed `key`, such as `totals_differ:us-108-1-h-2`, so it is noted once, links the source file and our saved copy, and stays pending until a named person closes it with what was done. |
| `stated_position` | `id` | What an official said they would do. Created only by approving a review item; carries the source link, our saved copy, and what kind of vote it is about |
| `event` | `key` (`vote_result:us-119-1-h-31`) | The site's feed: a bill introduced, a bill became law, a roll call decided, a member voted against a stated position. Each real-world event is one row, with the source's date and when we first saw it. Written by `sbm_data/events.py`. |
| `correction` | `id` | The public corrections log: what we had wrong, what is right, who recorded it |
| `said_not_voted` (view) | person, vote | The only place a "said one thing, voted another" claim is decided. See below. |
| `importance` (view) | entity type, entity id | How much each roll call, new law and article matters, on a step from 1 to 4: 4 for a veto override, a vote to convict, passing a resolution of impeachment, or a bill that became law (from the day it was signed, as `bill_status` says); 3 for passing any other bill or resolution; 2 for a nomination or a treaty; 1 for everything else. An article takes the step of the roll call it was written from. The one place importance is decided. Read by the web app for the front page's lead; the shows' rundown builder is to read it for airtime. |
| `media_item`, `media_link` | `id` | Our articles, episodes and clips, and what each one is about |
| `wiki_entry`, `wiki_revision` | `id` | Reference entries and their edit history |
| `event_type` | `id` | The kinds of alert the site can send. Read by the web app. |
| `show` | `id` (`so-ordered`) | Our seven shows, in the order every show board lists them: name, what each covers (the header board's line, without its times), its proposed slot, and its place in the slate. The site shows no slot until the schedule is set. Read by the web app. |
| `show_segment` | `show_id`, `position` | Each show's rundown, in order: a segment's name, its minutes and what it is. Seeded for all seven shows from their show boards. Read by the web app. |
| `topic` | `id` (`budget`) | A sustained story we follow, such as a funding fight: its name, the kicker and line shown with it, one dated fact (the date, what it is, and the link it comes from), the editor who opened it, and when it was closed. Read by the web app, which gives each open topic a tab. Read by becs. |
| `topic_bill` | `topic_id`, `bill_id` | The bills an editor has said belong to a topic, and who added each. Everything a topic's page shows about a bill is read from `public_record`; nothing about the bill is copied here. Read by the web app. Read by becs. |
| `topic_fact` | `id` | What is known about a topic, one timed fact a row: its day and Eastern time, what happened, who says so and the link. A row with none of those three says what is not known. A fact can mark the moment U.S. forces entered hostilities or the president's written report, which the War Powers clock counts from. Holds who added each and who withdrew it. Read by the web app, on the topic's page and, for a topic with a hostilities fact, on the War Monitor. |
| `topic_notice` (view) | topic, notice | The government notices a topic lists: those whose title holds one of the topic's `watch_words` as a whole word, from the day its facts say force was used, or from the day it was opened. The only place that match is decided. Read by the web app. |
| `episode` | `media_id` (its `media_item`) | An episode's own fields: its show, its edition when the show is Yea or Nay (house or senate; no other show has one), the bill it is about, its question, the thumbnail's hook and stake, the ticker line, and the editor who published it |
| `episode_source` | `media_id`, `position` | Every document an episode shows, and the segment it is shown in. Listed under the episode's video, in rundown order. |
| `episode_fact` | `media_id`, `position` | The key facts an episode puts on screen beside a document: up to three per segment, each tied to one of the episode's sources |
| `episode_document` (view) | `media_id`, `segment` | The document each segment shows on air, and our saved copy of it (`fetch_log`). Read by OBS's setup, the pre-flight, and the web app's broadcast pages, which serve the copy. |
| `article` | `media_id` (its `media_item`) | An article's own fields: the writer, the roll call it was written from, its body, the writer's draft as first stored, the record's fact sheet for that roll call as it stood when the text last passed the checker (kept whole, so a reader can always see what the article rested on), the editor who changed the text if one did, and the editor who published it. Its headline, summary and published date are its `media_item`; what it is about is `media_link`. Read by the web app. |
| `passage` | `id` (`constitution-1-7-2`) | One quotation, word for word, from our saved copy of an official document (the Constitution, the House or Senate rules, the U.S. Code) that a lesson may rest on: its label, its words, the official link at its nearest anchor, the `fetch_log` row of the copy the words were found in, and the editor who added it. Read by the lessons and, through them, the web app. |
| `lesson` | `media_id` (its `media_item`) | A lesson on the Explainers page: its place in the course, the lesson writer, its body, and the writer's draft as stored, whose source lines name the passages each fact rests on; and the editor who published it. Its title and published date are its `media_item`, an `explainer`. Read by the web app. |
| `backstage_strip` | `strip_date` | One day of Backstage, the studio crew's story: the show whose studio it is in, the day's facts in a line, each line and who says or does it (and, when the strip gives them, who it is said to, how up to two of the others take it, from the reactions in `web/lib/reactions.json`, and whether the next line cuts it off), the facts it takes from the record, each with the page of the site it is on or an official (.gov) one off it, its writer, who approved it (`approved_by`: an editor's name, or "published automatically" when it posted with nobody's approval), when a person stopped it (`stopped_at`; a stopped day never posts by itself, whatever is drafted for it), and the YouTube id of the skit's video once it is up (`youtube_id`). The people are the cast in `web/lib/crew.json`; only their ids are here. Read by the web app. |
| `backstage_so_far` | `show_id`, `week` (its Monday) | What has happened in a show's studio before a week's strips, in two or three sentences: its words, their writer, and the editor who approved them. The show's page opens its story with the newest approved ones whose Monday has come. Read by the web app. |

### An article

Written through `sbm_data/editorial.py` (`scripts/articles.py`). Each rule is a test in `tests/test_articles.py`.

1. A draft is stored only if the writers' checker (`sbm_data/writers.py`) passes it, and it is checked again at the
   moment it is published. Every check is against the fact sheet the record gives for the roll call at that moment,
   never one the caller brings, so an article the record no longer bears out is not published.
2. It is a draft until a named editor publishes it, and a draft (a `media_item` with no `published` date) never
   appears on the site. No script and no agent publishes without an editor's name.
3. `edited_by` is set only while the text differs from the writer's draft. An edit is checked like a draft.
4. A published article is never rewritten. What it got wrong goes in `correction`.
5. `media_link` holds its roll call, the roll call's bill, and each member of that roll call whose name the text gives
   in full or as first and last name. A member named any other way is not linked.

### A passage

Written through `sbm_data/lessons.py` (`scripts/lessons.py`). Each rule is a test in `tests/test_lessons.py`.

1. A passage is stored only when its words are in our saved copy of the page it links. Spacing, HTML tags, script and
   style blocks, and GovInfo margin notes written plainly as `<<NOTE: …>>` in the page's HTML, as the House Manual
   writes them, do not count; every other character does, so a word an edition adds, like the House Manual's
   "[House]", is part of that edition's text. A public-law page writes its margin notes escaped, as
   `&lt;&lt;NOTE: …&gt;&gt;`, and a passage that runs across one is refused.
2. Its copy is saved by `sbm_data/fetch.py` under the source `lesson-sources`. The link's `#anchor` is not part of the
   download, so passages from one page share one copy.
3. A copy that is not text is refused, and a failed download stores nothing.
4. Adding one needs a named editor. Adding the same passage again writes nothing; an id that holds other words is
   refused, so a lesson's passage never changes under it.

### A lesson

Written through `sbm_data/lessons.py` (`scripts/lessons.py`). Each rule is a test in `tests/test_lessons.py`.

1. A lesson is one of the course's eight (`COURSE` in `sbm_data/lessons.py`), drafted by the writer the course names for
   it. Its title and place come from the course.
2. A draft is stored only when the check passes it: it has a source list, every source line's words are in the lesson
   word for word, every source line names a stored passage, and the lesson is 400 words or fewer. A refused draft stores
   nothing. The check does not judge whether a fact is right; the editor does.
3. Storing a draft again replaces one not yet published. A published lesson is never rewritten or published again.
4. Publishing needs a named editor and a date. Each document the lesson cites is saved again through `fetch.py` first,
   and the lesson is published only if every passage it cites is still in that newest copy.

### A Backstage strip

Written through `sbm_data/backstage.py` (`scripts/backstage.py`). Each rule is a test in `tests/test_backstage.py`.

1. A week is stored whole or not at all, and only if every strip passes the check: the cast and the seven studios, five to
   nine lines that fit a bubble, no real name that is not in the day's facts, no party, and nothing on the off-limits list.
   A line said to someone is said to someone else in the strip. A reaction is one the studio can draw, by someone else in the
   strip, at most two to a line. A line cut off is spoken, ends on "—", and has a line after it.
2. The check cannot tell whether a joke is mean or a time in dialogue is right, so nothing shows without a named editor. A
   strip nobody approved is never shown, on its date or after.
3. An approved strip shows from its own date, Eastern, and stays. It is not replaced; it is withdrawn first.
4. A file with a strip for every day of a week has one in every studio. A show covering a war or a death may sit the week out, and
   the file says why; the check says it back to whoever approves. A file with fewer days adds or replaces days, and the check
   says it could not look for a show left out.
5. The story so far in a studio is written with a week, passes the same check on names, parties and the off-limits list, and is
   approved with that week. Approved words are withdrawn before they are replaced, and the page goes back to the week before's.
6. Only an approved strip is given a video, and the site shows it from the strip's own day. A strip that is withdrawn and written
   again loses the video of the old one.

### An episode

Written through `sbm_data/editorial.py` (`scripts/episodes.py`). Each rule is a test in `tests/test_episodes.py`.

1. It is a draft until a named editor publishes it, and a draft (a `media_item` with no `published` date) never
   appears on the site.
2. Publishing needs the editor's name, the video's YouTube id, and at least one source.
3. Its sources are listed in rundown order, then in the order they were added. A source names one of its show's
   segments.
4. A published episode is never redrafted and gains no sources or key facts. What it got wrong goes in `correction`.
5. A key fact names one of the episode's sources, and a segment holds at most three.
6. A segment's on-air document (`episode_document`) is the first of its sources we hold a saved copy of: the newest
   download of that address that kept a file. A segment none of whose sources is saved shows no document.

### A topic

Written through `sbm_data/editorial.py` (`scripts/topics.py`). Each rule is a test in `tests/test_topics.py`.

1. Which bills belong to a topic is an editor's judgement, so opening a topic, adding a bill, setting its date and
   closing it each need a named editor.
2. A topic holds only bills the record holds.
3. Its dated fact is a real date with a label and the link it comes from, or it is absent.
4. A closed topic gains no bills and no facts, and has no tab. Its page stays.
5. A fact has a real day, who says it and the link; its time is given only when it is known. What is not known is a row
   of its own, with none of those.
6. One standing fact at most starts a topic's War Powers clock, and one at most is the report. Each has its time.
7. A list of facts is stored whole or not at all, and a fact already standing is not added again.
8. A fact that was wrong is withdrawn, never rewritten: it leaves the page and enters `correction` with what is right.
9. The words a topic watches for are an editor's, and are plain words. The notices they find need no review: each is its
   office's own title, shown under a heading that says it is the government's.

### When `said_not_voted` shows a row

All of these must hold. Each is a test in `tests/test_positions.py`.

1. The member's latest approved statement before the vote is a committed yea or nay. A later
   "leaning" or "undecided" statement withdraws an earlier commitment.
2. The statement is dated at least one day before the vote.
3. We hold a saved copy of the page it cites.
4. A named reviewer approved it.
5. The statement is about final passage and the roll call was a passage vote on the same bill.
   Statements about amendments, cloture or nominations are stored but never produce a row,
   because one bill has many such votes and nothing yet says which one a statement meant.
6. The member voted yea or nay, and the other way. Not voting and "present" are not flips.

`public_record.vote_event_kind` (view) reads a roll call's kind from its question text.
A question it does not recognise is "other" and can never produce a flip. Its `override` column says
whether the roll call was a vote to pass a bill over a veto, in either chamber's wording; an override keeps the kind its
question gives it, usually "other".

## reader — not rebuildable

Owned by the web app in `web/`: `web/lib/db/schema.ts` defines it and `npm run db:migrate`
applies it. The collectors never read or write it. Holds the least we can: districts, never
street addresses; no phone numbers; no record of how a reader answered a poll. No other app
reads these tables.

| Table | Key | What it holds |
|---|---|---|
| `app_user` | `id` | A reader's account: an email address and when it was made. `password_hash` is the scrypt hash of the reader's password with its settings and salt, never the password, and is empty for an account that signs in only by link or passkey. `failed_sign_ins` counts wrong passwords in a row from browsers the account doesn't know, and any sign-in clears it. After ten, `sign_in_paused_until` is when the next try may come: 30 seconds, doubling with each wrong password, up to an hour. At a hundred, no password from those browsers is checked until the reader signs in some other way. Nothing proves an address belongs to whoever made the account. |
| `login_link` | `token_hash` | A sign-in link that was emailed: the hash of its token, the address it went to, when it expires (15 minutes), when it was used. The link itself is not stored. |
| `session` | `token_hash` | A signed-in browser: the hash of its token and when it expires (30 days) |
| `known_browser` | token, user | A browser a reader has signed in on, kept after they sign out so strangers' wrong passwords never keep it waiting: the hash of the reader's id and its token together (one token per browser, for every reader who signs in on it, but hashed with each reader, so a copy of the table cannot tell which readers share a browser), its own count of wrong passwords in a row (at ten it is treated like any other browser), and when it stops being known (a year after it last signed in). The token itself is not stored. |
| `user_location` | user, division | The districts a reader lives in, as Open Civic Data division ids. The address that found them is sent once to the Census geocoder and kept nowhere. |
| `follow` | user, entity type, entity | What a reader follows: a `person` (id in `public_record.person`) or a `show` (id in `editorial.show`) |
| `alert_pref` | user, event type | The alerts a reader asked for by email. The event type is an id in `editorial.event_type`. Nothing sends alerts yet. |
| `passkey` | `id` (the credential id the device made) | A passkey a reader added: the account it signs in, its public key, the use count the device last reported, whether it stays on one device or is synced, how a browser reaches it, when it was added and last used. Nothing biometric: a fingerprint or face never leaves the device. A passkey works only on the web address it was made on. |
| `passkey_challenge` | `challenge` | A one-time value a device must sign: the reader adding a passkey, or empty for a sign-in, and when it expires (5 minutes). Deleted when used. |

Deleting an account deletes its row in `app_user`; every other table's rows go with it, and
the reader's unused sign-in links are deleted in the same statement.
