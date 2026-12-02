-- Read-only checks of the collectors for the total scan's fourth pass. Each query names its columns.
-- Run one with: psql -X -A -F ' | ' <store> -c "<the query>"

-- name: refusals and errors in the last day
SELECT source_id, coalesce(status::text, 'no answer') AS status, left(coalesce(error, ''), 90) AS error,
       count(*) AS requests, max(requested_at) AS last
FROM public_record.fetch_log
WHERE requested_at > now() - interval '1 day' AND (status IS NULL OR status NOT IN (200, 304))
GROUP BY 1, 2, 3
ORDER BY requests DESC;

-- name: last success per source
SELECT source_id, max(requested_at) AS last_success,
       round((extract(epoch FROM now() - max(requested_at)) / 3600)::numeric, 1) AS hours_ago
FROM public_record.fetch_log
WHERE status IN (200, 304)
GROUP BY 1
ORDER BY hours_ago DESC;

-- name: review queue
SELECT kind, split_part(coalesce(key, ''), ':', 1) AS oddity, count(*) AS pending, min(created_at) AS oldest
FROM editorial.review_item
WHERE status = 'pending'
GROUP BY 1, 2
ORDER BY pending DESC;

-- name: newest roll call per chamber
SELECT body_id, max(date) AS newest, count(*) FILTER (WHERE date >= (current_date - 7)::text) AS in_the_last_week
FROM public_record.vote_event
WHERE body_id IN ('us-house', 'us-senate')
GROUP BY 1;

-- name: schema applied
SELECT sha256 FROM public_record.schema_applied;

-- name: portraits for sitting officials
SELECT b.name AS office, count(DISTINCT t.person_id) AS people, count(DISTINCT pp.person_id) AS with_portrait
FROM public_record.term t
JOIN public_record.body b ON b.id = t.body_id
LEFT JOIN public_record.person_portrait pp ON pp.person_id = t.person_id
WHERE t.body_id IN ('us-house', 'us-senate', 'us-president', 'us-vice-president', 'scotus')
  AND t.start_date <= current_date::text AND (t.end_date IS NULL OR current_date::text < t.end_date)
GROUP BY 1
ORDER BY 1;
