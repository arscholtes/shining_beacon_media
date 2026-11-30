// What the About and Sources pages read: each source with what it gave us and when we last fetched it, and the
// corrections log.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type SourceSummary = {
  id: string; name: string; url: string | null; license: string | null;
  requests: number;
  /** the last day, UTC, a request to the source was logged; null if none ever was */
  lastFetched: string | null;
  records: { table: string; count: number }[];
};

export type Correction = { id: number; entityType: string; entityId: string; was: string; nowIs: string; createdBy: string; published: string };

/** @return [Promise<SourceSummary[]>] every source, by name, with the requests logged to it and the rows it gave each table, most first */
export async function sourceSummaries(q: Sql = sql): Promise<SourceSummary[]> {
  // The counts are taken once: left to itself, Postgres inlines them and counts every table again for each source.
  return q<SourceSummary[]>`
    with records as materialized (
      select source_id, 'bill' as tbl, count(*)::int as n from public_record.bill group by source_id
      union all select source_id, 'vote_event', count(*)::int from public_record.vote_event group by source_id
      union all select source_id, 'term', count(*)::int from public_record.term group by source_id
      union all select source_id, 'person', count(*)::int from public_record.person group by source_id
      union all select source_id, 'person_identifier', count(*)::int from public_record.person_identifier group by source_id
      union all select source_id, 'committee', count(*)::int from public_record.committee group by source_id
      union all select source_id, 'body', count(*)::int from public_record.body group by source_id
      union all select source_id, 'jurisdiction', count(*)::int from public_record.jurisdiction group by source_id
      union all select source_id, 'contact', count(*)::int from public_record.contact group by source_id
      union all select source_id, 'social_account', count(*)::int from public_record.social_account group by source_id
      union all select source_id, 'floor_day', count(*)::int from public_record.floor_day group by source_id
      union all select source_id, 'floor_action', count(*)::int from public_record.floor_action group by source_id
      union all select source_id, 'schedule_item', count(*)::int from public_record.schedule_item group by source_id
    ),
    fetched as (
      select source_id, count(*)::int as requests, to_char(max(requested_at) at time zone 'UTC', 'YYYY-MM-DD') as last
      from public_record.fetch_log group by source_id
    )
    select s.id, s.name, s.url, s.license, coalesce(f.requests, 0) as requests, f.last as "lastFetched",
           coalesce((select json_agg(json_build_object('table', r.tbl, 'count', r.n) order by r.n desc, r.tbl)
                     from records r where r.source_id = s.id), '[]') as records
    from public_record.source s
    left join fetched f on f.source_id = s.id
    order by s.name, s.id`;
}

/** @return [Promise<Correction[]>] the `limit` latest corrections, newest first; a correction is stored when it is published */
export async function corrections(limit: number, q: Sql = sql): Promise<Correction[]> {
  return q<Correction[]>`
    select id::int, entity_type as "entityType", entity_id as "entityId", was, now_is as "nowIs", created_by as "createdBy",
           to_char(published_at at time zone 'UTC', 'YYYY-MM-DD') as published
    from editorial.correction order by published_at desc, id desc limit ${limit}`;
}
