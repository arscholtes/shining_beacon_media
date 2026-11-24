-- Shining Beacon Media store (Postgres). SCHEMA.md describes every table and who owns it.
-- Three schemas by ownership: public_record can be rebuilt from its sources;
-- editorial and reader cannot, so no build may drop them.
CREATE SCHEMA IF NOT EXISTS public_record;
CREATE SCHEMA IF NOT EXISTS editorial;
CREATE SCHEMA IF NOT EXISTS reader;

-- ── public_record ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public_record.source (
  id TEXT PRIMARY KEY,            -- e.g. 'congress-legislators'
  name TEXT NOT NULL,
  url TEXT,
  license TEXT
);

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

CREATE TABLE IF NOT EXISTS public_record.bill (
  id TEXT PRIMARY KEY,            -- 'us-120-hr-1234', 'in-2027-hb-1001'
  body_id TEXT REFERENCES public_record.body(id), session TEXT, identifier TEXT NOT NULL,
  title TEXT, short_title TEXT, summary TEXT, plain_summary TEXT,
  introduced TEXT, sponsor_id TEXT REFERENCES public_record.person(id),
  status_step INTEGER,            -- step index on the status tracker
  status_text TEXT, law_number TEXT, url TEXT,
  source_id TEXT REFERENCES public_record.source(id)
);
CREATE TABLE IF NOT EXISTS public_record.bill_cosponsor (bill_id TEXT REFERENCES public_record.bill(id), person_id TEXT REFERENCES public_record.person(id), date TEXT, withdrawn TEXT);
ALTER TABLE public_record.bill_cosponsor ADD COLUMN IF NOT EXISTS original BOOLEAN;
CREATE UNIQUE INDEX IF NOT EXISTS ux_bill_cosponsor ON public_record.bill_cosponsor(bill_id, person_id);
CREATE TABLE IF NOT EXISTS public_record.bill_action (bill_id TEXT REFERENCES public_record.bill(id), date TEXT, actor TEXT, description TEXT, classification TEXT);
ALTER TABLE public_record.bill_action
  ADD COLUMN IF NOT EXISTS action_key TEXT,       -- hash of the action's fields; the source gives actions no id
  ADD COLUMN IF NOT EXISTS action_time TEXT,
  ADD COLUMN IF NOT EXISTS action_code TEXT,
  ADD COLUMN IF NOT EXISTS source_system TEXT,
  ADD COLUMN IF NOT EXISTS roll_call_url TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_bill_action ON public_record.bill_action(bill_id, action_key);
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
CREATE INDEX IF NOT EXISTS ix_vote_event_bill ON public_record.vote_event(bill_id);
CREATE TABLE IF NOT EXISTS public_record.vote_position (
  vote_event_id TEXT REFERENCES public_record.vote_event(id), person_id TEXT REFERENCES public_record.person(id), option TEXT,
  PRIMARY KEY (vote_event_id, person_id)
);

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
 ('election_reminder','An election or registration deadline is coming'),
 ('weekly_digest','Weekly digest')
ON CONFLICT (id) DO NOTHING;

-- ── reader ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reader.app_user (id TEXT PRIMARY KEY, email TEXT UNIQUE, display_name TEXT, created TEXT, reading_level TEXT DEFAULT 'plain');
CREATE TABLE IF NOT EXISTS reader.user_location (      -- districts, never street addresses
  user_id TEXT REFERENCES reader.app_user(id), label TEXT, jurisdiction_id TEXT REFERENCES public_record.jurisdiction(id)
);
CREATE TABLE IF NOT EXISTS reader.follow (user_id TEXT REFERENCES reader.app_user(id), entity_type TEXT, entity_id TEXT, created TEXT, PRIMARY KEY (user_id, entity_type, entity_id));
CREATE TABLE IF NOT EXISTS reader.alert_pref (user_id TEXT REFERENCES reader.app_user(id), event_type TEXT, email INTEGER, push INTEGER, sms INTEGER, PRIMARY KEY (user_id, event_type));
CREATE TABLE IF NOT EXISTS reader.notification (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id TEXT REFERENCES reader.app_user(id), event_type TEXT,
  entity_type TEXT, entity_id TEXT, channel TEXT, template TEXT, sent_at TEXT
);
