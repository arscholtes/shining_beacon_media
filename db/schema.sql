-- Shining Beacon Media — core database schema (SQLite; portable to Postgres)
-- Every row that came from outside carries a source_id so the site can cite it.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS source (
  id TEXT PRIMARY KEY,            -- e.g. 'congress-legislators'
  name TEXT NOT NULL,
  url TEXT,
  license TEXT,
  fetched_at TEXT
);

-- ── Geography & jurisdictions ────────────────────────────────────────────────
-- Uses Open Civic Data division ids where possible (ocd-division/country:us/state:in/...)
CREATE TABLE IF NOT EXISTS jurisdiction (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('country','state','federal_district','territory','county','place',
        'school_district','congressional_district','state_upper_district','state_lower_district','other')),
  parent_id TEXT REFERENCES jurisdiction(id),
  abbr TEXT,
  fips TEXT,
  source_id TEXT REFERENCES source(id)
);
CREATE INDEX IF NOT EXISTS ix_jur_parent ON jurisdiction(parent_id);
CREATE INDEX IF NOT EXISTS ix_jur_type ON jurisdiction(type);

-- ── Governing bodies (any branch, any level) ────────────────────────────────
CREATE TABLE IF NOT EXISTS body (
  id TEXT PRIMARY KEY,            -- e.g. 'us-house', 'in-senate', 'scotus', 'ca7', 'carmel-council'
  jurisdiction_id TEXT NOT NULL REFERENCES jurisdiction(id),
  branch TEXT NOT NULL CHECK (branch IN ('legislative','executive','judicial')),
  name TEXT NOT NULL,
  classification TEXT,            -- upper | lower | unicameral | council | cabinet | department | agency | supreme | appeals | district | territorial
  seats INTEGER,
  parent_body_id TEXT REFERENCES body(id),
  source_id TEXT REFERENCES source(id)
);

CREATE TABLE IF NOT EXISTS congress (
  number INTEGER PRIMARY KEY,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL
);

-- ── People & the offices they hold ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS person (
  id TEXT PRIMARY KEY,            -- bioguide id for Congress, ocd-person id for states, 'sbm-…' otherwise
  name TEXT NOT NULL,
  given_name TEXT, family_name TEXT,
  birth_date TEXT, death_date TEXT, gender TEXT,
  image_url TEXT,
  bioguide TEXT, openstates TEXT, govtrack TEXT, fec_ids TEXT, wikipedia TEXT, ballotpedia TEXT,
  source_id TEXT REFERENCES source(id)
);
CREATE INDEX IF NOT EXISTS ix_person_name ON person(name);

CREATE TABLE IF NOT EXISTS term (            -- one row per stint in an office
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id TEXT NOT NULL REFERENCES person(id),
  body_id TEXT REFERENCES body(id),
  office TEXT NOT NULL,           -- 'Representative', 'Senator', 'Delegate', 'Governor', 'Mayor', 'Justice'…
  jurisdiction_id TEXT REFERENCES jurisdiction(id),   -- the seat's district/state/place
  district TEXT,
  party TEXT,
  start_date TEXT, end_date TEXT,
  status TEXT DEFAULT 'served',   -- served | current | elect
  senate_class INTEGER,
  appointed_by TEXT,
  source_id TEXT REFERENCES source(id)
);
CREATE INDEX IF NOT EXISTS ix_term_person ON term(person_id);
CREATE INDEX IF NOT EXISTS ix_term_body ON term(body_id, status);

CREATE TABLE IF NOT EXISTS term_congress (    -- which Congresses a federal term overlapped
  term_id INTEGER REFERENCES term(id), congress INTEGER REFERENCES congress(number),
  PRIMARY KEY (term_id, congress)
);

CREATE TABLE IF NOT EXISTS contact (
  person_id TEXT REFERENCES person(id), kind TEXT, value TEXT, note TEXT
);

-- ── Social media: every account we follow, every post we keep ───────────────
CREATE TABLE IF NOT EXISTS social_account (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id TEXT NOT NULL REFERENCES person(id),
  platform TEXT NOT NULL,         -- x | facebook | instagram | youtube | bluesky | threads | tiktok | mastodon
  handle TEXT, platform_user_id TEXT,
  kind TEXT DEFAULT 'official',   -- official | campaign | personal
  tracked_since TEXT,
  source_id TEXT REFERENCES source(id),
  UNIQUE (person_id, platform, handle)
);
CREATE TABLE IF NOT EXISTS social_post (
  id TEXT PRIMARY KEY,            -- platform:post_id
  account_id INTEGER REFERENCES social_account(id),
  posted_at TEXT, text TEXT, url TEXT,
  media_kind TEXT,                -- none | image | video
  repost_of TEXT,
  deleted_at TEXT, archived_copy_url TEXT,
  context_note TEXT,              -- our editor's context line
  related_entity_type TEXT, related_entity_id TEXT
);

-- ── Committees ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS committee (
  id TEXT PRIMARY KEY, body_id TEXT REFERENCES body(id), parent_id TEXT REFERENCES committee(id),
  name TEXT NOT NULL, classification TEXT, url TEXT, jurisdiction_text TEXT,
  source_id TEXT REFERENCES source(id)
);
CREATE TABLE IF NOT EXISTS committee_membership (
  committee_id TEXT REFERENCES committee(id), person_id TEXT REFERENCES person(id),
  role TEXT, party TEXT, rank INTEGER, start_date TEXT, end_date TEXT
);

-- ── Legislation, votes and what members SAID before voting ──────────────────
CREATE TABLE IF NOT EXISTS bill (
  id TEXT PRIMARY KEY,            -- 'us-120-hr-1234', 'in-2027-hb-1001'
  body_id TEXT REFERENCES body(id), session TEXT, identifier TEXT NOT NULL,
  title TEXT, short_title TEXT, summary TEXT, plain_summary TEXT,
  introduced TEXT, sponsor_id TEXT REFERENCES person(id),
  status_step INTEGER,            -- pizza-tracker step index
  status_text TEXT, law_number TEXT, url TEXT,
  source_id TEXT REFERENCES source(id)
);
CREATE TABLE IF NOT EXISTS bill_cosponsor (bill_id TEXT REFERENCES bill(id), person_id TEXT REFERENCES person(id), date TEXT, withdrawn TEXT);
CREATE TABLE IF NOT EXISTS bill_action (bill_id TEXT REFERENCES bill(id), date TEXT, actor TEXT, description TEXT, classification TEXT);
CREATE TABLE IF NOT EXISTS vote_event (
  id TEXT PRIMARY KEY, body_id TEXT REFERENCES body(id), bill_id TEXT REFERENCES bill(id),
  date TEXT, roll_number INTEGER, motion TEXT, question TEXT, result TEXT, threshold TEXT,
  yea INTEGER, nay INTEGER, present INTEGER, not_voting INTEGER, source_id TEXT REFERENCES source(id)
);
CREATE TABLE IF NOT EXISTS vote_position (
  vote_event_id TEXT REFERENCES vote_event(id), person_id TEXT REFERENCES person(id), option TEXT,
  PRIMARY KEY (vote_event_id, person_id)
);
CREATE TABLE IF NOT EXISTS stated_position (     -- "said" half of Said ≠ Voted
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id TEXT REFERENCES person(id), bill_id TEXT REFERENCES bill(id), vote_event_id TEXT REFERENCES vote_event(id),
  position TEXT CHECK (position IN ('yea','nay','leaning_yea','leaning_nay','undecided')),
  stated_at TEXT, quote TEXT, source_url TEXT NOT NULL,
  source_kind TEXT,               -- statement | interview | floor | social_post | whip_count
  social_post_id TEXT REFERENCES social_post(id),
  verified_by TEXT
);

-- ── Executive branch ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS executive_action (
  id TEXT PRIMARY KEY, kind TEXT, number TEXT, title TEXT, president_id TEXT REFERENCES person(id),
  signed TEXT, published TEXT, fr_citation TEXT, status TEXT, status_step INTEGER, summary TEXT, url TEXT
);
CREATE TABLE IF NOT EXISTS agency_rule (
  id TEXT PRIMARY KEY, agency_body_id TEXT REFERENCES body(id), rin TEXT, docket TEXT, title TEXT,
  stage TEXT, comment_close TEXT, effective TEXT, url TEXT
);
CREATE TABLE IF NOT EXISTS nomination (
  id TEXT PRIMARY KEY, congress INTEGER, nominee_name TEXT, person_id TEXT REFERENCES person(id),
  position TEXT, target_body_id TEXT REFERENCES body(id), received TEXT, status_step INTEGER, status_text TEXT,
  final_vote_event_id TEXT REFERENCES vote_event(id)
);

-- ── Courts ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS court_coverage (body_id TEXT REFERENCES body(id), jurisdiction_id TEXT REFERENCES jurisdiction(id));
CREATE TABLE IF NOT EXISTS court_case (
  id TEXT PRIMARY KEY, court_body_id TEXT REFERENCES body(id), docket TEXT, name TEXT, term TEXT,
  granted TEXT, argued TEXT, decided TEXT, status_step INTEGER, question TEXT, holding TEXT,
  majority INTEGER, dissent INTEGER, url TEXT
);
CREATE TABLE IF NOT EXISTS case_vote (case_id TEXT REFERENCES court_case(id), person_id TEXT REFERENCES person(id), role TEXT, wrote INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS case_link (case_id TEXT REFERENCES court_case(id), entity_type TEXT, entity_id TEXT);

-- ── Elections & money ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS election (id TEXT PRIMARY KEY, jurisdiction_id TEXT REFERENCES jurisdiction(id), date TEXT, kind TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS finance_summary (
  person_id TEXT REFERENCES person(id), cycle INTEGER, period TEXT,
  raised REAL, spent REAL, cash_on_hand REAL, small_donor_share REAL, source_id TEXT REFERENCES source(id)
);

-- ── Our content ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS media_item (
  id TEXT PRIMARY KEY, kind TEXT CHECK (kind IN ('article','episode','clip','explainer','newsletter')),
  show TEXT, segment TEXT,         -- e.g. show 'Yea or Nay', segment 'Bill Breakdown'
  branch TEXT, title TEXT, dek TEXT, published TEXT, url TEXT, youtube_id TEXT
);
CREATE TABLE IF NOT EXISTS media_link (media_id TEXT REFERENCES media_item(id), entity_type TEXT, entity_id TEXT, timestamp_s INTEGER);
CREATE TABLE IF NOT EXISTS wiki_entry (
  id TEXT PRIMARY KEY, entity_type TEXT, entity_id TEXT, title TEXT, body_md TEXT,
  last_reviewed TEXT, reviewed_by TEXT, sources_json TEXT
);
CREATE TABLE IF NOT EXISTS wiki_revision (id INTEGER PRIMARY KEY AUTOINCREMENT, entry_id TEXT REFERENCES wiki_entry(id), author TEXT, status TEXT, diff TEXT, created TEXT);

-- ── Readers ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS app_user (id TEXT PRIMARY KEY, email TEXT UNIQUE, display_name TEXT, created TEXT, reading_level TEXT DEFAULT 'plain');
CREATE TABLE IF NOT EXISTS user_location (      -- we keep districts, not street addresses
  user_id TEXT REFERENCES app_user(id), label TEXT, jurisdiction_id TEXT REFERENCES jurisdiction(id)
);
CREATE TABLE IF NOT EXISTS follow (user_id TEXT REFERENCES app_user(id), entity_type TEXT, entity_id TEXT, created TEXT, PRIMARY KEY (user_id, entity_type, entity_id));
CREATE TABLE IF NOT EXISTS alert_pref (user_id TEXT REFERENCES app_user(id), event_type TEXT, email INTEGER, push INTEGER, sms INTEGER, PRIMARY KEY (user_id, event_type));
CREATE TABLE IF NOT EXISTS notification (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT REFERENCES app_user(id), event_type TEXT,
  entity_type TEXT, entity_id TEXT, channel TEXT, template TEXT, sent_at TEXT
);
CREATE TABLE IF NOT EXISTS poll_response (user_id TEXT, entity_type TEXT, entity_id TEXT, answer TEXT, created TEXT);

-- Event types the alert system understands (matches the email/text designs)
CREATE TABLE IF NOT EXISTS event_type (id TEXT PRIMARY KEY, label TEXT);
INSERT OR IGNORE INTO event_type VALUES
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
 ('weekly_digest','Weekly digest');
