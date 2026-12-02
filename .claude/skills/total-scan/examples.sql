-- Real pages for the total scan's crawl to start from: one of each kind, chosen at random from the store on every scan,
-- so repeated scans cover more of it. Read-only. Run with: psql -X -At -F ' ' <store> -f examples.sql
-- Each row is (kind, path). A kind the store holds nothing of is simply missing from the answer.

-- name: examples
SELECT kind, path FROM (
  (SELECT 'sitting House member' AS kind, '/members/' || t.person_id AS path FROM public_record.term t
   WHERE t.body_id = 'us-house' AND t.start_date <= current_date::text AND current_date::text < t.end_date ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'sitting senator', '/members/' || t.person_id FROM public_record.term t
   WHERE t.body_id = 'us-senate' AND t.start_date <= current_date::text AND current_date::text < t.end_date ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'member before 1900', '/members/' || t.person_id FROM public_record.term t
   WHERE t.body_id IN ('us-house', 'us-senate') AND t.end_date < '1900-01-01' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'member-elect', '/members/' || t.person_id FROM public_record.term t
   WHERE t.body_id IN ('us-house', 'us-senate') AND t.start_date > current_date::text ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'state legislator', '/members/' || t.person_id FROM public_record.term t
   WHERE t.person_id LIKE 'ocd-person/%' AND t.office <> 'Mayor' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'mayor', '/members/' || t.person_id FROM public_record.term t WHERE t.office = 'Mayor' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'president', '/members/' || t.person_id FROM public_record.term t WHERE t.body_id = 'us-president' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'justice', '/courts/justices/' || t.person_id FROM public_record.term t WHERE t.body_id = 'scotus' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'bill', '/bills/' || b.id FROM public_record.bill b ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'bill that became law', '/bills/' || b.id FROM public_record.bill b WHERE b.law_number IS NOT NULL ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'vetoed bill', '/bills/' || b.id FROM public_record.bill b WHERE b.status_text ILIKE 'Vetoed by President%' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'House roll call', '/votes/' || v.id FROM public_record.vote_event v
   WHERE v.body_id = 'us-house' AND v.source_id <> 'voteview' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'Senate roll call', '/votes/' || v.id FROM public_record.vote_event v
   WHERE v.body_id = 'us-senate' AND v.source_id <> 'voteview' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'roll call from Voteview', '/votes/' || v.id FROM public_record.vote_event v WHERE v.source_id = 'voteview' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'roll call with a source note', '/votes/' || v.id FROM public_record.vote_event v WHERE v.source_note IS NOT NULL ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'roll call whose totals differ', '/votes/' || v.id FROM public_record.vote_event v
   WHERE v.stated_totals IS NOT NULL ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'roll call listing a voter we hold no one for', '/votes/' || l.vote_event_id FROM public_record.vote_listed_voter l
   ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'House committee', '/committees/' || c.id FROM public_record.committee c
   WHERE c.body_id = 'us-house' AND c.parent_id IS NULL ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'subcommittee', '/committees/' || c.id FROM public_record.committee c WHERE c.parent_id IS NOT NULL ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'state committee', '/committees/' || replace(c.id, '/', '%2F') FROM public_record.committee c
   WHERE c.id LIKE 'ocd-organization/%' ORDER BY random() LIMIT 1)
  UNION ALL
  (SELECT 'Congress in the wiki', '/wiki/congress-' || c.number FROM public_record.congress c
   WHERE c.start_date <= current_date::text ORDER BY random() LIMIT 1)
) AS examples;
