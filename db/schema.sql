-- Shining Beacon Media store (Postgres). SCHEMA.md describes every table and who owns it.
-- Two schemas by ownership: public_record can be rebuilt from its sources; editorial cannot,
-- so no build may drop it. The reader schema belongs to the web app (web/lib/db/schema.ts).
CREATE SCHEMA IF NOT EXISTS public_record;
CREATE SCHEMA IF NOT EXISTS editorial;

CREATE TABLE IF NOT EXISTS public_record.schema_applied (   -- one row: the checksum of this file as last applied
  only_row BOOLEAN PRIMARY KEY DEFAULT true CHECK (only_row),
  sha256 TEXT NOT NULL
);

-- ── public_record ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public_record.source (
  id TEXT PRIMARY KEY,            -- e.g. 'congress-legislators'
  name TEXT NOT NULL,
  url TEXT,
  license TEXT
);
ALTER TABLE public_record.source ADD COLUMN IF NOT EXISTS citation TEXT;  -- what the publisher asks users to cite, where it asks

-- One row per request the fetch layer makes, including the ones that fail.
CREATE TABLE IF NOT EXISTS public_record.fetch_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES public_record.source(id),
  url TEXT NOT NULL,              -- keys and tokens replaced with REDACTED
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status INTEGER,                 -- 200 downloaded | 304 unchanged | other HTTP error | NULL: no answer
  bytes BIGINT, sha256 TEXT,
  last_modified TEXT, etag TEXT,  -- as the server sent them; sent back on the next request
  archive_path TEXT,
  error TEXT,
  loaded_at TIMESTAMPTZ           -- when a loader finished reading this download into the store
);
ALTER TABLE public_record.fetch_log
  ADD COLUMN IF NOT EXISTS loaded_from BIGINT REFERENCES public_record.fetch_log(id);  -- the earlier download these same bytes repeat
CREATE INDEX IF NOT EXISTS ix_fetch_log_url ON public_record.fetch_log(url, id);
CREATE INDEX IF NOT EXISTS ix_fetch_log_source_latest ON public_record.fetch_log(source_id, requested_at DESC, id DESC);  -- each source's latest fetch

-- One row per run of a scheduled job. A row with no result is a run still going, or one that was killed.
CREATE TABLE IF NOT EXISTS public_record.job_run (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job TEXT NOT NULL,              -- a name in sbm_data/jobs.py
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  result TEXT CHECK (result IN ('succeeded', 'failed')),
  error TEXT                      -- a failed run's exit status and the end of what it printed
);

-- Open Civic Data division ids where possible (ocd-division/country:us/state:in/...)
CREATE TABLE IF NOT EXISTS public_record.jurisdiction (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('country','state','federal_district','territory','county','place',
        'school_district','congressional_district','state_upper_district','state_lower_district','other')),
  parent_id TEXT REFERENCES public_record.jurisdiction(id) DEFERRABLE INITIALLY DEFERRED,
  abbr TEXT,
  fips TEXT,
  source_id TEXT REFERENCES public_record.source(id)
);
CREATE INDEX IF NOT EXISTS ix_jur_parent ON public_record.jurisdiction(parent_id);
CREATE INDEX IF NOT EXISTS ix_jur_type ON public_record.jurisdiction(type);
-- The day a state joined the Union, as CRS report R47747 gives it: for the 13 original states, the day each ratified the Constitution.
ALTER TABLE public_record.jurisdiction ADD COLUMN IF NOT EXISTS admitted TEXT;

CREATE TABLE IF NOT EXISTS public_record.body (
  id TEXT PRIMARY KEY,            -- e.g. 'us-house', 'in-upper', 'scotus', 'ca7'
  jurisdiction_id TEXT NOT NULL REFERENCES public_record.jurisdiction(id),
  branch TEXT NOT NULL CHECK (branch IN ('legislative','executive','judicial')),
  name TEXT NOT NULL,
  classification TEXT,            -- upper | lower | unicameral | council | cabinet | department | agency | supreme | appeals | district | territorial
  seats INTEGER,
  parent_body_id TEXT REFERENCES public_record.body(id) DEFERRABLE INITIALLY DEFERRED,
  source_id TEXT REFERENCES public_record.source(id)
);

CREATE TABLE IF NOT EXISTS public_record.congress (
  number INTEGER PRIMARY KEY,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public_record.person (
  id TEXT PRIMARY KEY,            -- ours, and permanent; outside ids live in person_identifier
  name TEXT NOT NULL,
  given_name TEXT, family_name TEXT,
  birth_date TEXT, death_date TEXT, gender TEXT,
  image_url TEXT,
  wikipedia TEXT, ballotpedia TEXT,
  source_id TEXT REFERENCES public_record.source(id)
);
CREATE INDEX IF NOT EXISTS ix_person_name ON public_record.person(name);
ALTER TABLE public_record.person
  DROP COLUMN IF EXISTS bioguide, DROP COLUMN IF EXISTS openstates,
  DROP COLUMN IF EXISTS govtrack, DROP COLUMN IF EXISTS fec_ids;

-- Every id an outside source uses for a person. person.id never changes; a new id is a new row here.
CREATE TABLE IF NOT EXISTS public_record.person_identifier (
  scheme TEXT NOT NULL,           -- bioguide | bioguide_previous | lis | govtrack | fec | icpsr | opensecrets | thomas | votesmart | wikidata | openstates | congress-watch
  value TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES public_record.person(id),
  source_id TEXT REFERENCES public_record.source(id),
  PRIMARY KEY (scheme, value)
);
CREATE INDEX IF NOT EXISTS ix_person_identifier_person ON public_record.person_identifier(person_id);

-- Each portrait a source gives for a person. It is linked from the source, never copied to our servers, and shown
-- with the credit its licence asks for.
CREATE TABLE IF NOT EXISTS public_record.portrait (
  person_id TEXT NOT NULL REFERENCES public_record.person(id),
  source_id TEXT NOT NULL REFERENCES public_record.source(id),
  file TEXT NOT NULL,             -- the source's own name for the image
  url TEXT NOT NULL,              -- where a page links the image from
  page_url TEXT NOT NULL,         -- the page its credit links to
  license TEXT,                   -- as the source gives it; empty when it gives none
  license_url TEXT,
  author TEXT,                    -- as the source gives it, as plain text
  attribution_required BOOLEAN,
  fetch_id BIGINT REFERENCES public_record.fetch_log(id),  -- the download that last gave it
  PRIMARY KEY (person_id, source_id, file)
);

-- The one portrait a page shows for a person: the official photo from unitedstates/images when there is one,
-- otherwise the first Wikimedia Commons image by file name. An image whose source gives no licence is never shown.
CREATE OR REPLACE VIEW public_record.person_portrait AS
SELECT DISTINCT ON (person_id) person_id, source_id, file, url, page_url, license, license_url, author, attribution_required
FROM public_record.portrait
WHERE license IS NOT NULL
ORDER BY person_id, source_id = 'unitedstates-images' DESC, file;

-- One row per stint in an office. No source gives a term an id, so the key is every
-- field that tells two stints apart; two state roles can share a start date.
CREATE TABLE IF NOT EXISTS public_record.term (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES public_record.person(id),
  body_id TEXT REFERENCES public_record.body(id),
  office TEXT NOT NULL,           -- 'Representative', 'Senator', 'Delegate', 'Governor', 'Mayor', 'Justice'…
  jurisdiction_id TEXT REFERENCES public_record.jurisdiction(id),   -- the seat's district/state/place
  district TEXT,
  party TEXT,
  start_date TEXT, end_date TEXT,
  status TEXT DEFAULT 'served',   -- served | current | elect
  senate_class INTEGER,
  appointed_by TEXT,
  source_id TEXT REFERENCES public_record.source(id),
  UNIQUE NULLS NOT DISTINCT (person_id, body_id, office, jurisdiction_id, district, start_date, end_date)
);
CREATE INDEX IF NOT EXISTS ix_term_person ON public_record.term(person_id);
CREATE INDEX IF NOT EXISTS ix_term_body ON public_record.term(body_id, status);

CREATE TABLE IF NOT EXISTS public_record.term_congress (    -- which Congresses a federal term overlapped
  term_id BIGINT REFERENCES public_record.term(id), congress INTEGER REFERENCES public_record.congress(number),
  PRIMARY KEY (term_id, congress)
);

CREATE TABLE IF NOT EXISTS public_record.contact (
  person_id TEXT REFERENCES public_record.person(id), kind TEXT, value TEXT, note TEXT,
  UNIQUE NULLS NOT DISTINCT (person_id, kind, value, note)
);
-- The source that gave the contact. A build removes a contact its source no longer gives, and any with no source.
ALTER TABLE public_record.contact ADD COLUMN IF NOT EXISTS source_id TEXT REFERENCES public_record.source(id);

CREATE TABLE IF NOT EXISTS public_record.social_account (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES public_record.person(id),
  platform TEXT NOT NULL,         -- x | facebook | instagram | youtube | bluesky | threads | tiktok | mastodon
  handle TEXT, platform_user_id TEXT,
  kind TEXT DEFAULT 'official',   -- official | campaign | personal
  tracked_since TEXT,
  source_id TEXT REFERENCES public_record.source(id),
  UNIQUE (person_id, platform, handle)
);
-- A post its author deleted is removed from this table; no copy is kept.
CREATE TABLE IF NOT EXISTS public_record.social_post (
  id TEXT PRIMARY KEY,            -- platform:post_id
  account_id BIGINT REFERENCES public_record.social_account(id),
  posted_at TEXT, text TEXT, url TEXT,
  media_kind TEXT,                -- none | image | video
  repost_of TEXT,
  context_note TEXT,
  related_entity_type TEXT, related_entity_id TEXT
);

CREATE TABLE IF NOT EXISTS public_record.committee (
  id TEXT PRIMARY KEY, body_id TEXT REFERENCES public_record.body(id),
  parent_id TEXT REFERENCES public_record.committee(id) DEFERRABLE INITIALLY DEFERRED,
  name TEXT NOT NULL, classification TEXT, url TEXT, jurisdiction_text TEXT,
  source_id TEXT REFERENCES public_record.source(id)
);
CREATE TABLE IF NOT EXISTS public_record.committee_membership (
  committee_id TEXT REFERENCES public_record.committee(id), person_id TEXT REFERENCES public_record.person(id),
  role TEXT, party TEXT, rank INTEGER, start_date TEXT, end_date TEXT,
  PRIMARY KEY (committee_id, person_id)
);
CREATE INDEX IF NOT EXISTS ix_committee_membership_person ON public_record.committee_membership(person_id);  -- a member's committees

CREATE TABLE IF NOT EXISTS public_record.bill (
  id TEXT PRIMARY KEY,            -- 'us-120-hr-1234', 'in-2027-hb-1001'
  body_id TEXT REFERENCES public_record.body(id), session TEXT, identifier TEXT NOT NULL,
  title TEXT, short_title TEXT, summary TEXT, plain_summary TEXT,
  introduced TEXT, sponsor_id TEXT REFERENCES public_record.person(id),
  status_text TEXT, law_number TEXT, url TEXT,
  source_id TEXT REFERENCES public_record.source(id)
);
ALTER TABLE public_record.bill DROP COLUMN IF EXISTS status_step;
CREATE INDEX IF NOT EXISTS ix_bill_sponsor ON public_record.bill(sponsor_id);                    -- a member's bills
CREATE INDEX IF NOT EXISTS ix_bill_session ON public_record.bill(session, introduced);          -- a Congress's bills, newest first
CREATE TABLE IF NOT EXISTS public_record.bill_cosponsor (bill_id TEXT REFERENCES public_record.bill(id), person_id TEXT REFERENCES public_record.person(id), date TEXT, withdrawn TEXT);
ALTER TABLE public_record.bill_cosponsor ADD COLUMN IF NOT EXISTS original BOOLEAN;
CREATE UNIQUE INDEX IF NOT EXISTS ux_bill_cosponsor ON public_record.bill_cosponsor(bill_id, person_id);
CREATE INDEX IF NOT EXISTS ix_bill_cosponsor_person ON public_record.bill_cosponsor(person_id);  -- a member's cosponsorships
CREATE TABLE IF NOT EXISTS public_record.bill_action (bill_id TEXT REFERENCES public_record.bill(id), date TEXT, actor TEXT, description TEXT, classification TEXT);
ALTER TABLE public_record.bill_action
  ADD COLUMN IF NOT EXISTS action_key TEXT,       -- hash of the action's fields; the source gives actions no id
  ADD COLUMN IF NOT EXISTS action_time TEXT,
  ADD COLUMN IF NOT EXISTS action_code TEXT,
  ADD COLUMN IF NOT EXISTS source_system TEXT,
  ADD COLUMN IF NOT EXISTS roll_call_url TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_bill_action ON public_record.bill_action(bill_id, action_key);
CREATE INDEX IF NOT EXISTS ix_bill_action_bill_date ON public_record.bill_action(bill_id, date);  -- a bill's latest action, from the index alone
CREATE INDEX IF NOT EXISTS ix_bill_action_code ON public_record.bill_action(action_code, source_system, bill_id) INCLUDE (date);  -- the bills at one step: sent to the President, vetoed
CREATE TABLE IF NOT EXISTS public_record.vote_event (
  id TEXT PRIMARY KEY, body_id TEXT REFERENCES public_record.body(id), bill_id TEXT REFERENCES public_record.bill(id),
  date TEXT, roll_number INTEGER, motion TEXT, question TEXT, result TEXT, threshold TEXT,
  yea INTEGER, nay INTEGER, present INTEGER, not_voting INTEGER, source_id TEXT REFERENCES public_record.source(id)
);
ALTER TABLE public_record.vote_event
  ADD COLUMN IF NOT EXISTS congress INTEGER,
  ADD COLUMN IF NOT EXISTS session INTEGER,
  ADD COLUMN IF NOT EXISTS time TEXT,             -- HH:MM, Eastern
  ADD COLUMN IF NOT EXISTS vote_type TEXT,        -- House only, e.g. '2/3 YEA-AND-NAY'
  ADD COLUMN IF NOT EXISTS url TEXT;
-- When a source's own totals differ from its member rows, both are kept: yea, nay, present and not_voting count the rows,
-- and stated_totals holds the source's totals as it states them. Empty when they agree.
ALTER TABLE public_record.vote_event
  ADD COLUMN IF NOT EXISTS stated_totals JSONB,
  ADD COLUMN IF NOT EXISTS source_note TEXT;      -- the source's own words about the vote, e.g. that its data is unavailable
-- The bill a vote's file names, as our bill id, whether or not the bill is stored. GovInfo publishes a bill days after it is
-- introduced, so a vote can come first; the votes loader sets bill_id from this once the bill is stored.
ALTER TABLE public_record.vote_event
  ADD COLUMN IF NOT EXISTS named_bill TEXT;
CREATE INDEX IF NOT EXISTS ix_vote_event_bill ON public_record.vote_event(bill_id);
CREATE INDEX IF NOT EXISTS ix_vote_event_body_date ON public_record.vote_event(body_id, date);  -- a chamber's latest votes
CREATE INDEX IF NOT EXISTS ix_vote_event_congress ON public_record.vote_event(congress, body_id, session);  -- a Congress's votes; what a loader holds
-- A voter a source lists whom we hold no person for, kept as the source prints them so the vote stays whole.
CREATE TABLE IF NOT EXISTS public_record.vote_listed_voter (
  vote_event_id TEXT NOT NULL REFERENCES public_record.vote_event(id),
  scheme TEXT NOT NULL, value TEXT NOT NULL,      -- the source's id for them: 'bioguide', 'lis' or 'icpsr', and the id
  name TEXT, party TEXT, state TEXT, option TEXT,
  PRIMARY KEY (vote_event_id, scheme, value)
);
CREATE TABLE IF NOT EXISTS public_record.vote_position (
  vote_event_id TEXT REFERENCES public_record.vote_event(id), person_id TEXT REFERENCES public_record.person(id), option TEXT,
  PRIMARY KEY (vote_event_id, person_id)
);
-- A member's votes and answers, read from the index alone. The key leads with the vote, and the table is stored in
-- roll-call order, so without the roll call and the answer held here a member's record visits a page per vote.
CREATE INDEX IF NOT EXISTS ix_vote_position_person_vote ON public_record.vote_position(person_id, vote_event_id) INCLUDE (option);
-- The person-only index it replaces: every lookup that one served, this one serves.
DROP INDEX IF EXISTS public_record.ix_vote_position_person;

CREATE TABLE IF NOT EXISTS public_record.executive_action (
  id TEXT PRIMARY KEY, kind TEXT, number TEXT, title TEXT, president_id TEXT REFERENCES public_record.person(id),
  signed TEXT, published TEXT, fr_citation TEXT, status TEXT, status_step INTEGER, summary TEXT, url TEXT
);
CREATE TABLE IF NOT EXISTS public_record.agency_rule (
  id TEXT PRIMARY KEY, agency_body_id TEXT REFERENCES public_record.body(id), rin TEXT, docket TEXT, title TEXT,
  stage TEXT, comment_close TEXT, effective TEXT, url TEXT
);
CREATE TABLE IF NOT EXISTS public_record.nomination (
  id TEXT PRIMARY KEY, congress INTEGER, nominee_name TEXT, person_id TEXT REFERENCES public_record.person(id),
  position TEXT, target_body_id TEXT REFERENCES public_record.body(id), received TEXT, status_step INTEGER, status_text TEXT,
  final_vote_event_id TEXT REFERENCES public_record.vote_event(id)
);

CREATE TABLE IF NOT EXISTS public_record.court_coverage (
  body_id TEXT REFERENCES public_record.body(id), jurisdiction_id TEXT REFERENCES public_record.jurisdiction(id),
  PRIMARY KEY (body_id, jurisdiction_id)
);
CREATE TABLE IF NOT EXISTS public_record.court_case (
  id TEXT PRIMARY KEY, court_body_id TEXT REFERENCES public_record.body(id), docket TEXT, name TEXT, term TEXT,
  granted TEXT, argued TEXT, decided TEXT, status_step INTEGER, question TEXT, holding TEXT,
  majority INTEGER, dissent INTEGER, url TEXT
);
CREATE TABLE IF NOT EXISTS public_record.case_vote (case_id TEXT REFERENCES public_record.court_case(id), person_id TEXT REFERENCES public_record.person(id), role TEXT, wrote INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS public_record.case_link (case_id TEXT REFERENCES public_record.court_case(id), entity_type TEXT, entity_id TEXT);

CREATE TABLE IF NOT EXISTS public_record.election (id TEXT PRIMARY KEY, jurisdiction_id TEXT REFERENCES public_record.jurisdiction(id), date TEXT, kind TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS public_record.finance_summary (
  person_id TEXT REFERENCES public_record.person(id), cycle INTEGER, period TEXT,
  raised NUMERIC, spent NUMERIC, cash_on_hand NUMERIC, small_donor_share NUMERIC,
  source_id TEXT REFERENCES public_record.source(id)
);

-- UCDP's state-based armed conflicts (sbm_data/loaders/ucdp.py). Every code is UCDP's own, as its codebook defines it.
CREATE TABLE IF NOT EXISTS public_record.armed_conflict (
  id TEXT PRIMARY KEY,                          -- UCDP's conflict_id
  location TEXT NOT NULL,                       -- the government side's country or countries, not necessarily where the fighting is
  incompatibility TEXT NOT NULL,                -- 1 territory, 2 government, 3 both
  territory_name TEXT, start_date TEXT, start_prec TEXT,
  gwno_loc TEXT, region TEXT,                   -- Gleditsch–Ward state codes and UCDP's region numbers, comma separated as published
  source_id TEXT NOT NULL REFERENCES public_record.source(id)
);
CREATE TABLE IF NOT EXISTS public_record.armed_conflict_year (
  conflict_id TEXT NOT NULL REFERENCES public_record.armed_conflict(id),
  year INTEGER NOT NULL,
  intensity_level TEXT NOT NULL,                -- 1: 25 to 999 battle deaths that year; 2: 1,000 or more
  cumulative_intensity TEXT NOT NULL,           -- 1 once the conflict has passed 1,000 battle deaths since it began
  type_of_conflict TEXT NOT NULL,               -- 1 extrasystemic, 2 interstate, 3 intrastate, 4 internationalized intrastate
  start_date2 TEXT, start_prec2 TEXT,           -- when the current episode reached 25 deaths
  ep_end TEXT, ep_end_date TEXT, ep_end_prec TEXT,  -- 1 when the next year is inactive, so an episode ends; always 0 in the newest year
  version TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES public_record.source(id),
  PRIMARY KEY (conflict_id, year)
);
CREATE TABLE IF NOT EXISTS public_record.conflict_party (     -- who fought on each side that year, one row per party UCDP's dyadic file names
  conflict_id TEXT NOT NULL,
  year INTEGER NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('A', 'B')),
  name TEXT NOT NULL,                           -- UCDP's name for the party
  role TEXT NOT NULL CHECK (role IN ('primary', 'secondary')),  -- secondary: a state sending troops to support that side
  source_id TEXT NOT NULL REFERENCES public_record.source(id),
  PRIMARY KEY (conflict_id, year, side, name),
  FOREIGN KEY (conflict_id, year) REFERENCES public_record.armed_conflict_year(conflict_id, year)
);
ALTER TABLE public_record.conflict_party ADD COLUMN IF NOT EXISTS state_code INTEGER;  -- a state's Gleditsch–Ward number as UCDP gives it; empty for an armed group or a state not yet settled
ALTER TABLE public_record.conflict_party ADD COLUMN IF NOT EXISTS flag TEXT;  -- its flag file on the website, /flags/<flag>.svg; empty for a state that no longer exists
CREATE TABLE IF NOT EXISTS public_record.conflict_event (     -- one event from UCDP's monthly candidate events, as its newest release gives it
  id TEXT PRIMARY KEY,                          -- UCDP's event id
  release TEXT NOT NULL,                        -- the candidate file it last came from: v26_0_11
  code_status TEXT NOT NULL,                    -- UCDP's own check on the event: Clear, Check deaths, Check dyad, ...
  type_of_violence TEXT NOT NULL,               -- 1 state-based, 2 non-state, 3 one-sided
  conflict_id TEXT, conflict_name TEXT,         -- not a reference: an event can name a conflict the yearly file does not hold yet
  dyad_id TEXT, dyad_name TEXT, side_a_id TEXT, side_a TEXT, side_b_id TEXT, side_b TEXT,
  date_start TEXT NOT NULL, date_end TEXT NOT NULL, date_prec TEXT,
  country TEXT, country_id TEXT, region TEXT, adm_1 TEXT, adm_2 TEXT, where_description TEXT, where_prec TEXT,
  latitude DOUBLE PRECISION, longitude DOUBLE PRECISION,
  deaths_a INTEGER, deaths_b INTEGER, deaths_civilians INTEGER, deaths_unknown INTEGER,
  best INTEGER NOT NULL, low INTEGER, high INTEGER,
  number_of_sources INTEGER, source_article TEXT,  -- the news reports the event was coded from: outlet, date, headline
  source_id TEXT NOT NULL REFERENCES public_record.source(id)
);

-- A notice a U.S. government office put in its own RSS feed: its title word for word, and the link. A notice that leaves the
-- feed stays; one its office changes is changed.
CREATE TABLE IF NOT EXISTS public_record.official_notice (
  url TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES public_record.source(id),
  title TEXT NOT NULL,
  day TEXT NOT NULL, clock TEXT,  -- Eastern; clock is empty when the office gives only the day
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Times in the three floor tables are Eastern, as the chambers publish them.
CREATE TABLE IF NOT EXISTS public_record.floor_day (        -- one sitting of a chamber
  body_id TEXT NOT NULL REFERENCES public_record.body(id),
  convened_at TEXT NOT NULL, legislative_day TEXT,
  adjourned_at TEXT,              -- empty while the chamber is sitting
  next_convene_at TEXT, next_is_pro_forma BOOLEAN,
  source_id TEXT REFERENCES public_record.source(id),
  PRIMARY KEY (body_id, convened_at)
);
CREATE TABLE IF NOT EXISTS public_record.floor_action (     -- what happened on the floor: the House as the Clerk logs it, the Senate as its Press Gallery does
  body_id TEXT NOT NULL REFERENCES public_record.body(id),
  source_action_id TEXT NOT NULL,
  acted_at TEXT, action_code TEXT, legis_num TEXT, bill_id TEXT REFERENCES public_record.bill(id),
  description TEXT, url TEXT,
  source_id TEXT REFERENCES public_record.source(id),
  PRIMARY KEY (body_id, source_action_id)
);
CREATE TABLE IF NOT EXISTS public_record.schedule_item (    -- a measure the House leadership listed for a week
  body_id TEXT NOT NULL REFERENCES public_record.body(id),
  source_item_id TEXT NOT NULL,
  week TEXT NOT NULL, category TEXT, legis_num TEXT, bill_id TEXT REFERENCES public_record.bill(id), title TEXT,
  added_at TEXT, removed_at TEXT,
  gone_from_file BOOLEAN NOT NULL DEFAULT false,   -- removed_at is when we noticed it missing, not a date the House gave
  source_id TEXT REFERENCES public_record.source(id),
  PRIMARY KEY (body_id, source_item_id)
);
-- Whether each chamber is sitting. Its newest floor_day decides, unless the Senate Press Gallery's floor log has timed
-- lines after that day's adjournment: senate.gov's file records a sitting only once it is over, so until then the log is
-- the only word that the Senate sits. Then the log's latest line decides. A line saying the Senate stands adjourned, stands
-- in recess, is (now) in recess, has adjourned, adjourned or recessed takes it out, at that line's time; any other line
-- means it is sitting, since the first line after the last such one. While the log decides, there is no return time:
-- the log gives one only in its own words, which log_said carries.
CREATE OR REPLACE VIEW public_record.chamber_status AS
WITH recorded AS (
  SELECT DISTINCT ON (body_id) body_id, adjourned_at IS NULL AS in_session, convened_at, adjourned_at, next_convene_at,
         next_is_pro_forma, source_id
  FROM public_record.floor_day ORDER BY body_id, convened_at DESC
), lines AS (
  SELECT a.body_id, a.acted_at, a.source_action_id, a.description,
         a.description ~* '^the senate\M.*\m(stands adjourned|stands in recess|is (now )?in recess|has adjourned|adjourned|recessed)\M' AS out
  FROM public_record.floor_action a JOIN recorded r ON r.body_id = a.body_id
  WHERE a.source_id = 'senate-floor-log' AND a.acted_at > r.adjourned_at
), latest AS (
  SELECT DISTINCT ON (body_id) body_id, acted_at, description, out FROM lines ORDER BY body_id, acted_at DESC, source_action_id DESC
), logged AS (
  SELECT l.body_id, l.acted_at AS log_at, l.description AS log_said, l.out,
         (SELECT min(s.acted_at) FROM lines s WHERE s.body_id = l.body_id AND s.acted_at > coalesce(
            (SELECT max(o.acted_at) FROM lines o WHERE o.body_id = l.body_id AND o.out AND o.acted_at < l.acted_at), '')) AS sitting_since
  FROM latest l
)
SELECT r.body_id,
       CASE WHEN g.body_id IS NULL THEN r.in_session ELSE NOT g.out END AS in_session,
       CASE WHEN g.body_id IS NULL THEN r.convened_at ELSE g.sitting_since END AS convened_at,
       CASE WHEN g.body_id IS NULL THEN r.adjourned_at WHEN g.out THEN g.log_at END AS adjourned_at,
       CASE WHEN g.body_id IS NULL THEN r.next_convene_at END AS next_convene_at,
       CASE WHEN g.body_id IS NULL THEN r.next_is_pro_forma END AS next_is_pro_forma,
       CASE WHEN g.body_id IS NULL THEN r.source_id ELSE 'senate-floor-log' END AS source_id,
       g.log_at, g.log_said
FROM recorded r LEFT JOIN logged g ON g.body_id = r.body_id;

-- How far a bill has got, worked out from the Library of Congress action codes in its history:
-- 8000 passed House, 17000 passed Senate, 28000 presented to the President, 36000 and 41000 became law.
CREATE OR REPLACE VIEW public_record.bill_status AS
SELECT bill_id, step, (ARRAY['Introduced', 'Passed one chamber', 'Passed both chambers', 'Sent to the President', 'Became law'])[step] AS step_name
FROM (
  SELECT b.id AS bill_id,
         CASE WHEN bool_or(a.action_code IN ('36000', '41000')) THEN 5
              WHEN bool_or(a.action_code = '28000') THEN 4
              WHEN bool_or(a.action_code = '8000') AND bool_or(a.action_code = '17000') THEN 3
              WHEN bool_or(a.action_code IN ('8000', '17000')) THEN 2
              ELSE 1 END AS step
  FROM public_record.bill b
  LEFT JOIN public_record.bill_action a ON a.bill_id = b.id AND a.source_system = 'Library of Congress'
  GROUP BY b.id
) steps;

-- For each roll call, whether each Republican and Democrat voted with the side most of their party took. A member's party
-- comes from their term in that chamber on the vote's date. Yea and Aye are yea; Nay and No are nay. A row exists only
-- when the member voted yea or nay and their party was not evenly split. Republicans and Democrats only: an independent
-- has no party side to compare with. Each party's side comes from party_side, below.
-- Kept, one row per roll call and party: the side most of the party took (yea, nay, or none when evenly split). Working it
-- out reads every member vote, about 29 s over the whole record, so Postgres stores the result. sbm_data.db.refresh_judgments
-- refreshes it after any load that writes votes or terms; until then a new vote is missing from party_line_vote, never wrong.
-- It is dropped and made again only when it is missing or its rule below has changed, because making it locks every
-- page that reads it for as long as that takes. 'rule:…' is the first 12 hex digits of the SHA-256 of the rule's text
-- with its whitespace collapsed, kept as the view's comment; tests/test_schema_apply.py fails when it does not match the
-- rule written here. Any other edit to this file leaves the stored view alone.
DO $$
DECLARE
  built_from text := obj_description(to_regclass('public_record.party_side'), 'pg_class');
BEGIN
  -- One built before fingerprints was built from the rule of 2026-11-29, whose fingerprint this is.
  IF to_regclass('public_record.party_side') IS NOT NULL AND built_from IS NULL THEN
    built_from := 'rule:' || '9e01fa5d4fdc';
    EXECUTE 'COMMENT ON MATERIALIZED VIEW public_record.party_side IS ' || quote_literal(built_from);
  END IF;
  IF built_from IS DISTINCT FROM 'rule:9e01fa5d4fdc' THEN
    DROP MATERIALIZED VIEW IF EXISTS public_record.party_side CASCADE;
    CREATE MATERIALIZED VIEW public_record.party_side AS
    SELECT vote_event_id, party,
           CASE WHEN count(*) FILTER (WHERE side = 'yea') > count(*) FILTER (WHERE side = 'nay') THEN 'yea'
                WHEN count(*) FILTER (WHERE side = 'nay') > count(*) FILTER (WHERE side = 'yea') THEN 'nay' END AS side
    FROM (
      SELECT vp.vote_event_id, t.party,
             CASE WHEN vp.option IN ('Yea', 'Aye') THEN 'yea' WHEN vp.option IN ('Nay', 'No') THEN 'nay' END AS side
      FROM public_record.vote_event ve
      JOIN public_record.vote_position vp ON vp.vote_event_id = ve.id
      JOIN public_record.term t ON t.person_id = vp.person_id AND t.body_id = ve.body_id
                               AND t.start_date <= ve.date AND ve.date < t.end_date
      WHERE t.party IN ('Republican', 'Democrat')
    ) cast_vote
    GROUP BY vote_event_id, party;
    COMMENT ON MATERIALIZED VIEW public_record.party_side IS 'rule:9e01fa5d4fdc';
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS ux_party_side ON public_record.party_side(vote_event_id, party);  -- also what a refresh that does not block readers needs

CREATE OR REPLACE VIEW public_record.party_line_vote AS
SELECT c.vote_event_id, c.congress, c.person_id, c.party, c.side, p.side AS party_side, c.side = p.side AS with_party
FROM (
  SELECT ve.id AS vote_event_id, ve.congress, vp.person_id, t.party,
         CASE WHEN vp.option IN ('Yea', 'Aye') THEN 'yea' WHEN vp.option IN ('Nay', 'No') THEN 'nay' END AS side
  FROM public_record.vote_event ve
  JOIN public_record.vote_position vp ON vp.vote_event_id = ve.id
  JOIN public_record.term t ON t.person_id = vp.person_id AND t.body_id = ve.body_id
                           AND t.start_date <= ve.date AND ve.date < t.end_date
  WHERE t.party IN ('Republican', 'Democrat')
) c
JOIN public_record.party_side p USING (vote_event_id, party)
WHERE c.side IS NOT NULL AND p.side IS NOT NULL;

-- How often a member voted with their party in a Congress: the rows of party_line_vote, counted.
CREATE OR REPLACE VIEW public_record.votes_with_party AS
SELECT person_id, congress, count(*)::int AS votes_counted,
       (count(*) FILTER (WHERE with_party))::int AS with_party,
       round(100.0 * count(*) FILTER (WHERE with_party) / count(*), 1)::float AS percent
FROM public_record.party_line_vote
GROUP BY person_id, congress;

-- How many of a chamber's roll calls in a Congress a member answered. A roll call counts for a member when it lists
-- them: the House Clerk and the Senate list every member sitting that day, with Not Voting for those who did not answer.
-- Every answer but Not Voting counts as answered: Yea, Aye, Nay, No, Present, and a candidate's name in an election for
-- Speaker. A paired or announced position (Voteview's Paired Yea, Paired Nay, Announced Yea, Announced Nay) is a member
-- who did not vote, and the chambers counted them as not voting, so it is not an answer.
CREATE OR REPLACE VIEW public_record.vote_participation AS
SELECT vp.person_id, ve.body_id, ve.congress, count(*)::int AS roll_calls,
       (count(*) FILTER (WHERE vp.option NOT IN ('Not Voting', 'Paired Yea', 'Paired Nay', 'Announced Yea', 'Announced Nay')))::int AS answered,
       round(100.0 * count(*) FILTER (WHERE vp.option NOT IN ('Not Voting', 'Paired Yea', 'Paired Nay', 'Announced Yea', 'Announced Nay'))
             / count(*), 1)::float AS percent
FROM public_record.vote_event ve
JOIN public_record.vote_position vp ON vp.vote_event_id = ve.id
GROUP BY vp.person_id, ve.body_id, ve.congress;

-- One row per sitting member of the House or Senate.
-- serving_since: the start of their unbroken run of terms in that chamber. A term starting more than 31 days after the one
--   before it ended begins a new run; the legislator files often start a term the day after the last one ended, or on the
--   first day of a session, and those small gaps are not breaks in service.
-- next_election: the year of the November before the term ends.
-- next_result: decided once that election's results are in, meaning some term in the chamber starts on the day this one
--   ends. 'reelected' when the member holds that next term; 'leaving' when someone else holds this seat next; otherwise
--   'uncalled'. Empty before results are in, and for delegates and the Resident Commissioner, whose races the
--   congress-watch roster does not cover.
CREATE OR REPLACE VIEW public_record.member_service AS
WITH chamber_term AS (
  SELECT person_id, body_id, start_date,
         start_date::date - lag(end_date::date) OVER (PARTITION BY person_id, body_id ORDER BY start_date) AS gap_days
  FROM public_record.term
  WHERE body_id IN ('us-house', 'us-senate') AND status <> 'elect'
)
SELECT c.person_id, c.body_id, c.office, c.jurisdiction_id,
       (SELECT max(r.start_date) FROM chamber_term r
        WHERE r.person_id = c.person_id AND r.body_id = c.body_id AND r.start_date <= c.start_date
          AND (r.gap_days IS NULL OR r.gap_days > 31)) AS serving_since,
       c.end_date AS term_ends,
       extract(year FROM c.end_date::date - interval '2 months')::int AS next_election,
       CASE WHEN c.office NOT IN ('Representative', 'Senator')
              OR NOT EXISTS (SELECT 1 FROM public_record.term n WHERE n.body_id = c.body_id AND n.start_date = c.end_date) THEN NULL
            WHEN EXISTS (SELECT 1 FROM public_record.term n
                         WHERE n.person_id = c.person_id AND n.body_id = c.body_id AND n.start_date = c.end_date) THEN 'reelected'
            WHEN EXISTS (SELECT 1 FROM public_record.term n
                         WHERE n.body_id = c.body_id AND n.jurisdiction_id = c.jurisdiction_id AND n.start_date = c.end_date) THEN 'leaving'
            ELSE 'uncalled' END AS next_result
FROM public_record.term c
WHERE c.status = 'current' AND c.body_id IN ('us-house', 'us-senate');

-- ── editorial ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS editorial.stated_position (     -- the "said" half of said ≠ voted
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id TEXT REFERENCES public_record.person(id), bill_id TEXT REFERENCES public_record.bill(id),
  vote_event_id TEXT REFERENCES public_record.vote_event(id),
  position TEXT CHECK (position IN ('yea','nay','leaning_yea','leaning_nay','undecided')),
  stated_at TEXT, quote TEXT, source_url TEXT NOT NULL,
  source_kind TEXT,               -- statement | interview | floor | social_post | whip_count
  social_post_id TEXT REFERENCES public_record.social_post(id),
  verified_by TEXT
);
-- The review queue. A proposal from a tool or an agent waits here until a named person decides.
CREATE TABLE IF NOT EXISTS editorial.review_item (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind TEXT NOT NULL,             -- stated_position
  raw_input TEXT,
  source_url TEXT,
  source_fetch_id BIGINT REFERENCES public_record.fetch_log(id),   -- our saved copy of the source
  proposed JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_by TEXT NOT NULL,       -- 'agent' or a person's name
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_by TEXT, decided_at TIMESTAMPTZ, decision_note TEXT,
  CHECK (status = 'pending' OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
-- A source oddity (kind 'source_oddity') carries a fixed key, e.g. 'totals_differ:us-108-1-h-2', so it is noted once.
ALTER TABLE editorial.review_item ADD COLUMN IF NOT EXISTS key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_review_item_key ON editorial.review_item(key);
ALTER TABLE editorial.stated_position
  DROP COLUMN IF EXISTS verified_by,
  ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'passage',  -- passage | cloture | amendment | nomination
  ADD COLUMN IF NOT EXISTS source_fetch_id BIGINT REFERENCES public_record.fetch_log(id),
  ADD COLUMN IF NOT EXISTS review_item_id BIGINT REFERENCES editorial.review_item(id);

CREATE TABLE IF NOT EXISTS editorial.correction (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
  was TEXT NOT NULL, now_is TEXT NOT NULL,
  created_by TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- What a roll call was a vote on, read from its question. Anything unrecognised is 'other'. override says whether it was a
-- vote to pass a bill over the President's veto: the House asks it as passage with the President's objections notwithstanding,
-- the Senate as overriding the veto. An override keeps the kind its question gives it, so the flip check is unchanged.
CREATE OR REPLACE VIEW public_record.vote_event_kind AS
SELECT id AS vote_event_id,
       CASE WHEN question ILIKE '%amendment%' THEN 'amendment'
            WHEN question ILIKE '%cloture%' THEN 'cloture'
            WHEN question ILIKE 'On the Nomination%' THEN 'nomination'
            WHEN question ILIKE 'On Passage%'
              OR question ILIKE 'On Motion to Suspend the Rules and Pass%'
              OR question ILIKE 'On Motion to Suspend the Rules and Agree%'
              OR question ILIKE 'On Agreeing to the Resolution%'
              OR question IN ('On the Joint Resolution', 'On the Resolution', 'On the Concurrent Resolution') THEN 'passage'
            ELSE 'other' END AS kind,
       COALESCE(question ILIKE '%Objections of the President%' OR question ILIKE 'On Overriding the Veto%', false) AS override
FROM public_record.vote_event;

-- The only place "said one thing, voted another" is decided. A row appears when all of these hold:
-- the latest approved statement before the vote is a committed yea or nay, we hold a saved copy of
-- its source, it was made on an earlier day than the vote, it is about the kind of question voted
-- on, and the member voted the other way.
CREATE OR REPLACE VIEW editorial.said_not_voted AS
WITH latest AS (
  SELECT DISTINCT ON (ve.id, sp.person_id)
         ve.id AS vote_event_id, sp.id AS stated_position_id, sp.person_id, sp.bill_id, sp.position, sp.stated_at,
         sp.source_url, sp.source_fetch_id
  FROM editorial.stated_position sp
  JOIN editorial.review_item ri ON ri.id = sp.review_item_id AND ri.status = 'approved'
  JOIN public_record.vote_event ve ON ve.bill_id = sp.bill_id AND sp.stated_at < ve.date
  JOIN public_record.vote_event_kind k ON k.vote_event_id = ve.id AND k.kind = sp.scope
  WHERE sp.scope = 'passage'   -- one bill can have many amendment and cloture votes, and we cannot yet tell which one a statement meant
  ORDER BY ve.id, sp.person_id, sp.stated_at DESC, sp.id DESC
), cast_vote AS (
  SELECT vote_event_id, person_id,
         CASE WHEN option IN ('Yea', 'Aye') THEN 'yea' WHEN option IN ('Nay', 'No') THEN 'nay' END AS voted
  FROM public_record.vote_position
)
SELECT l.person_id, l.vote_event_id, l.bill_id, l.stated_position_id, l.position AS said, c.voted, l.stated_at, l.source_url
FROM latest l JOIN cast_vote c USING (vote_event_id, person_id)
WHERE l.position IN ('yea', 'nay') AND l.source_fetch_id IS NOT NULL AND c.voted IS NOT NULL AND c.voted <> l.position;

CREATE TABLE IF NOT EXISTS editorial.media_item (
  id TEXT PRIMARY KEY, kind TEXT CHECK (kind IN ('article','episode','clip','explainer','newsletter')),
  show TEXT, segment TEXT,         -- e.g. show 'Yea or Nay', segment 'Bill Breakdown'
  branch TEXT, title TEXT, dek TEXT, published TEXT, url TEXT, youtube_id TEXT
);
CREATE TABLE IF NOT EXISTS editorial.media_link (media_id TEXT REFERENCES editorial.media_item(id), entity_type TEXT, entity_id TEXT, timestamp_s INTEGER);
CREATE TABLE IF NOT EXISTS editorial.wiki_entry (
  id TEXT PRIMARY KEY, entity_type TEXT, entity_id TEXT, title TEXT, body_md TEXT,
  last_reviewed TEXT, reviewed_by TEXT, sources_json TEXT
);
CREATE TABLE IF NOT EXISTS editorial.wiki_revision (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id TEXT REFERENCES editorial.wiki_entry(id), author TEXT, status TEXT, diff TEXT, created TEXT
);

-- Event types the alert system understands (matches the email and text designs)
CREATE TABLE IF NOT EXISTS editorial.event_type (id TEXT PRIMARY KEY, label TEXT);
INSERT INTO editorial.event_type VALUES
 ('vote_scheduled','A bill you follow is scheduled for a vote'),
 ('vote_result','A vote you follow was decided'),
 ('rep_voted','Your representatives voted'),
 ('said_not_voted','A representative voted against their stated position'),
 ('bill_introduced','New bill from your representatives or on a topic you follow'),
 ('became_law','A bill you follow became law'),
 ('executive_action','New executive order or action'),
 ('case_granted','The Supreme Court agreed to hear a case'),
 ('case_decided','A court case you follow was decided'),
 ('comment_closing','A rule comment period is closing'),
 ('nomination_vote','A nomination is getting a vote'),
 ('local_agenda','A local meeting agenda was posted'),
 ('new_episode','A new Yea or Nay episode'),
 ('show_live','A show you follow goes live'),
 ('election_reminder','An election or registration deadline is coming'),
 ('weekly_digest','Weekly digest')
ON CONFLICT (id) DO NOTHING;

-- Our own shows, in the order every show board lists them. Covers is the header board's line for each, without its times.
-- Slots are proposals, and the site does not show them.
CREATE TABLE IF NOT EXISTS editorial.show (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, covers TEXT NOT NULL, slot TEXT NOT NULL, position INTEGER NOT NULL UNIQUE
);
-- A store seeded before Among Nations has In Congress Assembled sixth; it moves to seventh before Among Nations takes sixth.
UPDATE editorial.show SET position = 7 WHERE id = 'in-congress-assembled' AND position = 6;
INSERT INTO editorial.show VALUES
 ('yea-or-nay','Yea or Nay','Bills in Congress','Tue (House) and Thu (Senate), 7 PM',1),
 ('the-whip-count','The Whip Count','Vote nights, live','Mon 7 PM, and live on major votes',2),
 ('faithfully-executed','Faithfully Executed','White House and agencies','Wed 7 PM',3),
 ('so-ordered','So Ordered','The Supreme Court and federal bench','Fri noon, and opinion days',4),
 ('the-several-states','The Several States','Statehouses, local, territories','Sat 10 AM',5),
 ('among-nations','Among Nations','Treaties, war powers, arms and aid','Sun 11 AM',6),
 ('in-congress-assembled','In Congress Assembled','History, from the record','First Sunday, 6 PM',7)
ON CONFLICT (id) DO NOTHING;
-- A store seeded with the first wording takes the header board's; a line an editor has changed since is left alone.
UPDATE editorial.show SET covers = v.new
FROM (VALUES
 ('yea-or-nay','One bill per episode','Bills in Congress'),
 ('so-ordered','The courts','The Supreme Court and federal bench'),
 ('in-congress-assembled','History, from the Congressional Wiki','History, from the record')
) AS v(id, old, new)
WHERE show.id = v.id AND show.covers = v.old;

-- A sustained story we follow, such as a funding fight. Which bills belong to it is an editor's judgement; what the
-- site shows about each bill is read from public_record. key_date is one dated fact with the link it comes from.
CREATE TABLE IF NOT EXISTS editorial.topic (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, kicker TEXT, line TEXT,
  key_date TEXT, key_date_label TEXT, key_date_source TEXT,
  opened_by TEXT NOT NULL, opened_at TIMESTAMPTZ NOT NULL DEFAULT now(), closed_at TIMESTAMPTZ,
  CHECK ((key_date IS NULL) = (key_date_label IS NULL) AND (key_date IS NULL) = (key_date_source IS NULL))
);
CREATE TABLE IF NOT EXISTS editorial.topic_bill (
  topic_id TEXT NOT NULL REFERENCES editorial.topic(id), bill_id TEXT NOT NULL REFERENCES public_record.bill(id),
  added_by TEXT NOT NULL, added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (topic_id, bill_id)
);
-- What is known about a topic, one fact a row: when it happened (Eastern; the time only when it is known), who says so and
-- the link. A row with no day, name or link says what is not known. war_powers_step marks the two moments the War Powers
-- Resolution counts from: forces entering hostilities, and the president's written report to Congress.
CREATE TABLE IF NOT EXISTS editorial.topic_fact (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic_id TEXT NOT NULL REFERENCES editorial.topic(id),
  day TEXT, clock TEXT,           -- 2026-11-20, 01:57
  says TEXT NOT NULL CHECK (says <> ''),
  said_by TEXT CHECK (said_by <> ''), source_url TEXT,
  war_powers_step TEXT CHECK (war_powers_step IN ('hostilities', 'report')),
  added_by TEXT NOT NULL CHECK (added_by <> ''), added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_by TEXT CHECK (withdrawn_by <> ''), withdrawn_at TIMESTAMPTZ,  -- a withdrawn fact is off the page and in `correction`
  CHECK ((day IS NULL) = (said_by IS NULL) AND (day IS NULL) = (source_url IS NULL)),
  CHECK (clock IS NULL OR day IS NOT NULL),
  CHECK (war_powers_step IS NULL OR clock IS NOT NULL),
  CHECK ((withdrawn_by IS NULL) = (withdrawn_at IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_topic_fact_step ON editorial.topic_fact(topic_id, war_powers_step) WHERE withdrawn_at IS NULL;
ALTER TABLE editorial.topic ADD COLUMN IF NOT EXISTS watch_words TEXT[];  -- letters, spaces and hyphens only: topic_notice puts them in a pattern
-- The government notices a topic lists: those whose title holds one of its watch words as a whole word, whatever the capitals,
-- from the day its facts say force was used, or from the day the topic was opened when none does.
CREATE OR REPLACE VIEW editorial.topic_notice AS
SELECT t.id AS topic_id, n.url, n.source_id, n.title, n.day, n.clock
FROM editorial.topic t
JOIN public_record.official_notice n ON n.title ~* ('\m(' || array_to_string(t.watch_words, '|') || ')\M')
WHERE n.day >= coalesce((SELECT f.day FROM editorial.topic_fact f WHERE f.topic_id = t.id AND f.war_powers_step = 'hostilities' AND f.withdrawn_at IS NULL),
                        to_char(t.opened_at AT TIME ZONE 'America/New_York', 'YYYY-MM-DD'));

-- Each show's rundown, segment by segment, as its show board gives it.
CREATE TABLE IF NOT EXISTS editorial.show_segment (
  show_id TEXT NOT NULL REFERENCES editorial.show(id), position INTEGER NOT NULL,
  name TEXT NOT NULL, minutes INTEGER NOT NULL, about TEXT NOT NULL,
  PRIMARY KEY (show_id, position), UNIQUE (show_id, name)
);
INSERT INTO editorial.show_segment VALUES
 ('yea-or-nay',1,'The Question',2,'What the bill would do, in one sentence, the way the Clerk would read it.'),
 ('yea-or-nay',2,'Bill Breakdown',10,'Section by section: what changes, who it touches, when it takes effect.'),
 ('yea-or-nay',3,'The Ledger',4,'What it costs and who pays, with the estimate and its source on screen.'),
 ('yea-or-nay',4,'For & Against',8,'The strongest case each side makes, in its own words.'),
 ('yea-or-nay',5,'Where They Stand',5,'Who has said what, set next to how they have voted.'),
 ('yea-or-nay',6,'Your Call',3,'You vote. We show the result beside the real roll call.'),
 ('the-whip-count',1,'The Count',6,'Where the vote stands, seat by seat, and what it takes to pass.'),
 ('the-whip-count',2,'The Undecideds',6,'Who has not committed. Named only when they have said so on the record.'),
 ('the-whip-count',3,'The Call',15,'The bells ring. The vote, live, with the threshold on screen.'),
 ('the-whip-count',4,'Said vs. Voted',5,'Statements set next to votes, with dates and links.'),
 ('the-whip-count',5,'The Aftermath',4,'What happens next, and when.'),
 ('faithfully-executed',1,'The Signing Desk',5,'What was signed this week: orders, proclamations, bills.'),
 ('faithfully-executed',2,'The Fine Print',9,'What the text directs, to whom, and by when.'),
 ('faithfully-executed',3,'The Agency File',6,'Rules proposed and finalized, from the Federal Register.'),
 ('faithfully-executed',4,'Advice & Consent',4,'Nominations, and where each one stands in the Senate.'),
 ('faithfully-executed',5,'Checks',5,'Lawsuits, oversight, and what Congress can do.'),
 ('faithfully-executed',6,'Comment Period',3,'Dockets open for public comment, and how to file one.'),
 ('so-ordered',1,'The Question',3,'The question presented, in plain words.'),
 ('so-ordered',2,'Below',5,'How the case got here, court by court.'),
 ('so-ordered',3,'The Bench',8,'Oral argument: who asked what.'),
 ('so-ordered',4,'The Holding',6,'What the Court decided, and the vote.'),
 ('so-ordered',5,'In Their Words',6,'The passages that matter, read from the opinions.'),
 ('so-ordered',6,'Monday Morning',4,'What changes for you, and what does not.'),
 ('the-several-states',1,'The Map',4,'Which legislatures are in session, and what is on their calendars.'),
 ('the-several-states',2,'The Laboratory',9,'One policy tried in one state, and what happened.'),
 ('the-several-states',3,'Statehouse Roll Call',6,'The state votes that mattered this week.'),
 ('the-several-states',4,'Closer to Home',5,'County, city and school board.'),
 ('the-several-states',5,'The Territories',4,'Puerto Rico, Guam, the U.S. Virgin Islands, American Samoa, the Northern Marianas, and the District.'),
 ('the-several-states',6,'Your Statehouse',2,'How to find yours and reach it.'),
 ('among-nations',1,'The Dispatch',4,'What happened abroad this week that a branch of our government has to answer.'),
 ('among-nations',2,'The Treaty Table',7,'What is signed, what is waiting in the Senate, and what two thirds would take.'),
 ('among-nations',3,'War Monitor',8,'Where the United States is using force, under what authority, and which clocks are running.'),
 ('among-nations',4,'The Purse Abroad',6,'Arms sales, aid and sanctions: what Congress paid for, and what it can stop.'),
 ('among-nations',5,'The Cable',5,'One document, read in full: a communiqué, a resolution, a notice to Congress.'),
 ('among-nations',6,'Advice & Consent',3,'Ambassadors and envoys: who is nominated, and where each one stands.'),
 ('in-congress-assembled',1,'The Record',5,'The document on the table: the bill, the Journal, the page.'),
 ('in-congress-assembled',2,'The Room',6,'Who was there, and what the chamber looked like then.'),
 ('in-congress-assembled',3,'The Debate',9,'What they said, from the Record.'),
 ('in-congress-assembled',4,'The Division',5,'The roll call, as it was recorded.'),
 ('in-congress-assembled',5,'The Echo',5,'What it changed, and where it shows up today.')
ON CONFLICT DO NOTHING;

-- An episode's own fields; its title, published date and video are its media_item. A draft has no published date.
CREATE TABLE IF NOT EXISTS editorial.episode (
  media_id TEXT PRIMARY KEY REFERENCES editorial.media_item(id),
  show_id TEXT NOT NULL REFERENCES editorial.show(id),
  edition TEXT CHECK (edition IN ('house','senate')),   -- Yea or Nay's two editions; no other show has one
  bill_id TEXT NOT NULL REFERENCES public_record.bill(id),
  question TEXT NOT NULL,         -- the bill as one question the Clerk could read
  hook TEXT, stake TEXT,          -- the thumbnail's four-word hook and its one line on what is at stake
  ticker TEXT,                    -- the host overlay's NOW line
  published_by TEXT               -- the editor who published it
);
ALTER TABLE editorial.episode ALTER COLUMN edition DROP NOT NULL;
ALTER TABLE editorial.episode DROP CONSTRAINT IF EXISTS episode_yea_or_nay_edition;
ALTER TABLE editorial.episode ADD CONSTRAINT episode_yea_or_nay_edition CHECK (edition IS NOT NULL OR show_id <> 'yea-or-nay');
-- An article's own fields; its headline, summary and published date are its media_item. A draft has no published date.
CREATE TABLE IF NOT EXISTS editorial.article (
  media_id TEXT PRIMARY KEY REFERENCES editorial.media_item(id),
  writer TEXT NOT NULL,           -- the writer's key, as its agent file names it
  vote_event_id TEXT NOT NULL REFERENCES public_record.vote_event(id),
  body TEXT NOT NULL,
  draft JSONB NOT NULL,           -- the writer's draft as stored: headline, summary, body and source list
  sheet JSONB NOT NULL,           -- the fact sheet it was written from, whole
  edited_by TEXT,                 -- the editor whose text differs from the draft
  published_by TEXT               -- the editor who published it
);
-- One quotation, word for word, from our saved copy of an official document, that a lesson may rest on.
CREATE TABLE IF NOT EXISTS editorial.passage (
  id TEXT PRIMARY KEY,            -- e.g. constitution-1-7-2
  label TEXT NOT NULL,            -- "Constitution, Article I, Section 7, Clause 2"
  words TEXT NOT NULL,            -- as the editor gave them; found in the copy, spacing and markup aside
  url TEXT NOT NULL,              -- the official text, at its nearest anchor
  fetch_id BIGINT NOT NULL REFERENCES public_record.fetch_log(id),  -- our saved copy the words were found in
  added_by TEXT NOT NULL CHECK (added_by <> ''),
  added_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- A lesson on the Explainers page: one of the course's lessons, drafted by a lesson writer from passages.
CREATE TABLE IF NOT EXISTS editorial.lesson (
  media_id TEXT PRIMARY KEY REFERENCES editorial.media_item(id),  -- the lesson's id in the course; its media_item is an 'explainer'
  place INTEGER NOT NULL UNIQUE CHECK (place > 0),  -- its place in the course, 1 first
  writer TEXT NOT NULL,           -- the lesson writer's key, e.g. madison
  body TEXT NOT NULL,
  draft JSONB NOT NULL,           -- the writer's draft as stored, with the source line for each fact
  published_by TEXT               -- the editor who published it
);
-- One day's Backstage strip, the studio crew's story: drafted ahead, and shown from its date once a named editor approves it.
CREATE TABLE IF NOT EXISTS editorial.backstage_strip (
  strip_date TEXT PRIMARY KEY,    -- the day it shows from, Eastern
  show_id TEXT NOT NULL REFERENCES editorial.show(id),  -- the show whose studio it is set in
  clock TEXT,                     -- the time in the studio, "10:29 a.m."
  today TEXT NOT NULL,            -- the day's facts, in a line
  lines JSONB NOT NULL,           -- in order: who, and what they say or do; who is an id in web/lib/crew.json, or becs
  facts JSONB NOT NULL,           -- what the strip takes from the record, each with the page it is from
  writer TEXT NOT NULL CHECK (writer <> ''),
  stored_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by TEXT CHECK (approved_by <> ''),  -- the editor; a strip without one is never shown
  approved_at TIMESTAMPTZ
);
ALTER TABLE editorial.backstage_strip ADD COLUMN IF NOT EXISTS youtube_id TEXT;  -- the skit's own video, once it is up
ALTER TABLE editorial.backstage_strip ADD COLUMN IF NOT EXISTS stopped_at TIMESTAMPTZ;  -- when a person stopped it; a stopped day never posts by itself
-- What has happened in a show's studio so far, in two or three sentences: written with each week's strips, and shown on the show's
-- page from that week's Monday once a named editor approves it.
CREATE TABLE IF NOT EXISTS editorial.backstage_so_far (
  show_id TEXT NOT NULL REFERENCES editorial.show(id),
  week TEXT NOT NULL,             -- the week it opens, by its Monday, Eastern
  words TEXT NOT NULL CHECK (words <> ''),
  writer TEXT NOT NULL CHECK (writer <> ''),
  stored_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by TEXT CHECK (approved_by <> ''),  -- the editor; words without one are never shown
  approved_at TIMESTAMPTZ,
  PRIMARY KEY (show_id, week)
);
-- Every document an episode shows, in the order added within its segment.
CREATE TABLE IF NOT EXISTS editorial.episode_source (
  media_id TEXT NOT NULL REFERENCES editorial.episode(media_id), position INTEGER NOT NULL,
  segment TEXT NOT NULL,          -- one of the show's segments, checked in sbm_data/editorial.py
  publisher TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, dated TEXT,
  PRIMARY KEY (media_id, position)
);
-- The key facts an episode puts on screen beside a document. Each names one of the episode's own sources; a segment holds
-- at most three, checked in sbm_data/editorial.py.
CREATE TABLE IF NOT EXISTS editorial.episode_fact (
  media_id TEXT NOT NULL REFERENCES editorial.episode(media_id), position INTEGER NOT NULL,
  segment TEXT NOT NULL, text TEXT NOT NULL, source_position INTEGER NOT NULL,
  PRIMARY KEY (media_id, position),
  FOREIGN KEY (media_id, source_position) REFERENCES editorial.episode_source(media_id, position)
);
-- How much each roll call, new law and article matters, on a step from 1 to 4, for the front page's lead and the shows' airtime.
-- 4: a veto override, a vote to convict, passing a resolution of impeachment (its title begins "Impeaching"), or a bill that
-- became law, as bill_status says, from the day it was signed. 3: passing any other bill or resolution. 2: a nomination or a
-- treaty's resolution of ratification. 1: everything else, amendments, cloture and motions among them. An article matters as
-- much as the roll call it was written from.
CREATE OR REPLACE VIEW editorial.importance AS
-- NOT MATERIALIZED lets a reader's filter on one roll call or article reach the rows below, instead of every roll call being
-- stepped first.
WITH vote AS NOT MATERIALIZED (
  SELECT ve.id,
         CASE WHEN k.override OR ve.question = 'Guilty or Not Guilty' OR (k.kind = 'passage' AND b.title ILIKE 'Impeaching%') THEN 4
              WHEN k.kind = 'passage' THEN 3
              WHEN k.kind = 'nomination' OR ve.question ILIKE '%Resolution of Ratification%' THEN 2
              ELSE 1 END AS step
  FROM public_record.vote_event ve
  JOIN public_record.vote_event_kind k ON k.vote_event_id = ve.id
  LEFT JOIN public_record.bill b ON b.id = ve.bill_id
)
SELECT 'vote_event' AS entity_type, id AS entity_id, step FROM vote
UNION ALL
SELECT 'bill', bill_id, 4 FROM public_record.bill_status WHERE step = 5
UNION ALL
SELECT 'article', a.media_id, v.step FROM editorial.article a JOIN vote v ON v.id = a.vote_event_id;

-- The document each segment of an episode shows on air: the first of the segment's sources, in the order they were added,
-- that we hold a saved copy of. The copy is the newest download of that address that kept a file; a refused or failed
-- download is not one. OBS loads it from our own site, so nothing on air waits on the publisher's site.
CREATE OR REPLACE VIEW editorial.episode_document AS
SELECT DISTINCT ON (es.media_id, es.segment)
       es.media_id, es.segment, es.position AS source_position, es.publisher, es.title, es.url, es.dated,
       saved.id AS fetch_id, saved.archive_path
FROM editorial.episode_source es
CROSS JOIN LATERAL (SELECT f.id, f.archive_path FROM public_record.fetch_log f
                    WHERE f.url = es.url AND f.status IN (200, 304) AND f.archive_path IS NOT NULL
                    ORDER BY f.id DESC LIMIT 1) saved
ORDER BY es.media_id, es.segment, es.position;

-- The site's feed of things that happened. key is fixed per real-world event, so finding the same
-- event again changes nothing. occurred_at is the source's date; detected_at is when we first saw it.
CREATE TABLE IF NOT EXISTS editorial.event (
  key TEXT PRIMARY KEY,           -- e.g. 'vote_result:us-119-1-h-31'
  event_type TEXT NOT NULL REFERENCES editorial.event_type(id),
  entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
  occurred_at TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_event_entity ON editorial.event(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS ix_event_occurred ON editorial.event(occurred_at);                  -- the feed, newest first
CREATE INDEX IF NOT EXISTS ix_event_type_occurred ON editorial.event(event_type, occurred_at);  -- the feed of one kind, newest first
CREATE INDEX IF NOT EXISTS ix_event_type_entity_latest ON editorial.event(event_type, entity_type, occurred_at DESC NULLS LAST);  -- the latest roll calls, undated last, with no sort

