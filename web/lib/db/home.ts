// What the front page reads from the collectors' tables: floor status, the latest roll calls and bills, counts and sources.
import type { ChamberStatus } from "../floor.ts";
import { sql } from "./client.ts";

type Sql = typeof sql;

export type Chamber = ChamberStatus & { name: string; sourceId: string | null };

export type VoteEntry = {
  id: string; chamber: string; date: string | null; question: string | null;
  /** the source's own word for the outcome */
  result: string | null;
  yea: number | null; nay: number | null; notVoting: number | null;
  bill: { id: string; identifier: string; title: string | null } | null;
  url: string | null; sourceId: string | null;
};

export type BillEntry = {
  id: string; event: "became_law" | "bill_introduced"; date: string | null; identifier: string; title: string | null;
  sponsor: string | null; step: number; stepName: string; sourceId: string | null;
};

export type Source = { id: string; name: string; url: string | null };

/** @return [Promise<Chamber[]>] each chamber's newest sitting as public_record.chamber_status decides it, Congress first */
export async function chamberStatuses(q: Sql = sql): Promise<Chamber[]> {
  return q<Chamber[]>`
    select s.body_id as body, b.name, s.in_session as "inSession", s.convened_at as "convenedAt", s.adjourned_at as "adjournedAt",
           s.next_convene_at as "nextConveneAt", s.next_is_pro_forma as "nextIsProForma", s.source_id as "sourceId",
           s.log_at as "logAt", s.log_said as "logSaid"
    from public_record.chamber_status s
    join public_record.body b on b.id = s.body_id
    order by case s.body_id when 'us-house' then 1 when 'us-senate' then 2 else 3 end, s.body_id`;
}

/** @return [Promise<{ number: number; startDate: string } | null>] the first Congress that begins after `today`, YYYY-MM-DD */
export async function nextCongress(today: string, q: Sql = sql): Promise<{ number: number; startDate: string } | null> {
  const [row] = await q<{ number: number; startDate: string }[]>`
    select number, start_date as "startDate" from public_record.congress where start_date > ${today} order by start_date limit 1`;
  return row ?? null;
}

/**
 * @param today [string] the day asked about, YYYY-MM-DD
 * @return [Promise<{ number: number; startDate: string }>] the Congress that began last, up to and including that day
 */
export async function sittingCongress(today: string, q: Sql = sql): Promise<{ number: number; startDate: string }> {
  const [row] = await q<{ number: number; startDate: string }[]>`
    select number, start_date as "startDate" from public_record.congress where start_date <= ${today} order by start_date desc limit 1`;
  if (!row) throw new Error(`public_record.congress holds no Congress that has begun by ${today}`);
  return row;
}

/** @return [Promise<VoteEntry[]>] the `limit` newest roll calls in the feed, the latest first */
export async function latestVotes(limit: number, q: Sql = sql): Promise<VoteEntry[]> {
  return q<VoteEntry[]>`
    select v.id, b.name as chamber, v.date, v.question, v.result, v.yea, v.nay, v.not_voting as "notVoting",
           case when bl.id is null then null
                else json_build_object('id', bl.id, 'identifier', bl.identifier, 'title', coalesce(bl.title, bl.short_title)) end as bill,
           v.url, v.source_id as "sourceId"
    from editorial.event e
    join public_record.vote_event v on v.id = e.entity_id
    join public_record.body b on b.id = v.body_id
    left join public_record.bill bl on bl.id = v.bill_id
    where e.event_type = 'vote_result' and e.entity_type = 'vote_event'
    order by e.occurred_at desc nulls last, v.time desc nulls last, v.id desc
    limit ${limit}`;
}

/** @return [Promise<BillEntry[]>] the `limit` newest bills in the feed, a new law ahead of a bill introduced the same day */
export async function latestBills(limit: number, q: Sql = sql): Promise<BillEntry[]> {
  // The newest events are picked first so bill_status is worked out for those bills only.
  return q<BillEntry[]>`
    with picked as (
      select e.entity_id as id, e.event_type as event, e.occurred_at as date
      from editorial.event e
      where e.entity_type = 'bill' and e.event_type in ('became_law', 'bill_introduced')
      order by e.occurred_at desc nulls last, (e.event_type = 'became_law') desc, e.entity_id desc
      limit ${limit}
    )
    select bl.id, k.event, k.date, bl.identifier, coalesce(bl.title, bl.short_title) as title, p.name as sponsor,
           s.step, s.step_name as "stepName", bl.source_id as "sourceId"
    from picked k
    join public_record.bill bl on bl.id = k.id
    join public_record.bill_status s on s.bill_id = bl.id and s.bill_id = any(array(select id from picked))
    left join public_record.person p on p.id = bl.sponsor_id
    order by k.date desc nulls last, (k.event = 'became_law') desc, bl.id desc`;
}

export type Counts = { bills: number; votes: number; committees: number; legislators: number };

/** @return [Promise<Counts>] how much of the record is loaded; legislators are people holding a legislative seat on `today` */
export async function counts(today: string, q: Sql = sql): Promise<Counts> {
  const [row] = await q<Counts[]>`
    select (select count(*) from public_record.bill)::int as bills,
           (select count(*) from public_record.vote_event)::int as votes,
           (select count(*) from public_record.committee)::int as committees,
           (select count(distinct t.person_id) from public_record.term t join public_record.body b on b.id = t.body_id
             where b.branch = 'legislative' and (t.start_date is null or t.start_date <= ${today})
               and (t.end_date is null or t.end_date > ${today}))::int as legislators`;
  return row!;
}

/** @return [Promise<Source[]>] the sources with these ids, by name */
export async function sourcesOf(ids: (string | null)[], q: Sql = sql): Promise<Source[]> {
  return q<Source[]>`select id, name, url from public_record.source where id = any(${ids.filter((id) => id !== null)}::text[]) order by name`;
}
