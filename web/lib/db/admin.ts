// What the admin's front page reads: how much waits in the review queue, the store's size, and each source's last request.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type SourceHealth = {
  id: string; name: string;
  /** when the source was last asked, as an ISO time */
  lastRequested: string;
  failed: boolean;
  /** the downloader's error, or the HTTP status, of a failed last request */
  error: string | null;
};

/** @return [Promise<number>] the review items no person has decided */
export async function reviewsWaiting(q: Sql = sql): Promise<number> {
  const [row] = await q<{ n: number }[]>`select count(*)::int as n from editorial.review_item where status = 'pending'`;
  return row!.n;
}

/** @return [Promise<number>] the size of the whole database, in bytes */
export async function storeBytes(q: Sql = sql): Promise<number> {
  const [row] = await q<{ bytes: string }[]>`select pg_database_size(current_database()) as bytes`;
  return Number(row!.bytes);
}

/** @return [Promise<SourceHealth[]>] each source the downloader has asked, by name, with how its latest request went */
export async function sourceHealth(q: Sql = sql): Promise<SourceHealth[]> {
  return q<SourceHealth[]>`
    select s.id, s.name, to_char(l.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "lastRequested",
           (l.status is null or l.status >= 400) as failed,
           case when l.status is null or l.status >= 400 then coalesce(l.error, 'HTTP ' || l.status) end as error
    from public_record.source s
    join lateral (select requested_at, status, error from public_record.fetch_log f
                  where f.source_id = s.id order by f.requested_at desc, f.id desc limit 1) l on true
    order by s.name, s.id`;
}
