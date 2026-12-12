// What the floor reads: who holds each seat on a day, a chamber's latest roll call, the House's list for the week, and
// the bills of a Congress. A bill's step comes from public_record.bill_status.
import { sql } from "./client.ts";
import { searchText } from "./search.ts";
import type { StateSeated } from "../floor.ts";

type Sql = typeof sql;

export type LatestVote = {
  id: string; date: string | null; question: string | null;
  /** the source's own word for the outcome */
  result: string | null;
  bill: { id: string; identifier: string } | null;
  /** each member's answer in the source's own words, by person id */
  answers: Record<string, string>;
};

export type FloorWeek = { week: string; items: { category: string | null; legisNum: string | null; billId: string | null; title: string | null }[] };

export type TrackedBill = {
  id: string; identifier: string; title: string | null; step: number; stepName: string;
  /** the source's latest action, in its words */
  statusText: string | null;
  lastAction: string | null;
};

/**
 * @return [Promise<StateSeated[]>] the members whose term in the chamber covers the day, YYYY-MM-DD, by seat then name,
 *   each with their state's initials and name and the day it joined the Union
 */
export async function seatedMembers(bodyId: string, day: string, q: Sql = sql): Promise<StateSeated[]> {
  return q<StateSeated[]>`
    select "personId", name, party, place, state, "stateName", admitted from (
      select distinct on (t.person_id) t.person_id as "personId", p.name, t.party, j.name as place, j.abbr as state, s.name as "stateName", s.admitted
      from public_record.term t
      join public_record.person p on p.id = t.person_id
      left join public_record.jurisdiction j on j.id = t.jurisdiction_id
      -- A Senate seat is the state itself; every other seat, in the House or a statehouse, is a district inside its state.
      left join public_record.jurisdiction s on s.id = case when j.type = 'state' then j.id else j.parent_id end
      where t.body_id = ${bodyId} and t.start_date <= ${day} and (t.end_date is null or ${day} < t.end_date)
      order by t.person_id, t.start_date desc
    ) seated
    order by place, name`;
}

/** @return [Promise<LatestVote | null>] the chamber's newest roll call with every member's answer, or null when it has none */
export async function latestVote(bodyId: string, q: Sql = sql): Promise<LatestVote | null> {
  const [row] = await q<LatestVote[]>`
    select v.id, v.date, v.question, v.result,
           case when b.id is null then null else json_build_object('id', b.id, 'identifier', b.identifier) end as bill,
           coalesce((select json_object_agg(vp.person_id, vp.option) from public_record.vote_position vp where vp.vote_event_id = v.id), '{}') as answers
    from (select * from public_record.vote_event where body_id = ${bodyId}
          order by date desc nulls last, time desc nulls last, roll_number desc nulls last limit 1) v
    left join public_record.bill b on b.id = v.bill_id`;
  return row ?? null;
}

/** @return [Promise<FloorWeek | null>] the House's list for the latest week begun by the day, without the items it took off */
export async function weekOnTheFloor(day: string, q: Sql = sql): Promise<FloorWeek | null> {
  const [row] = await q<FloorWeek[]>`
    with this_week as (select max(week) as week from public_record.schedule_item where body_id = 'us-house' and week <= ${day})
    select w.week, coalesce(json_agg(json_build_object('category', s.category, 'legisNum', s.legis_num, 'billId', s.bill_id, 'title', s.title)
                                     order by s.category, s.source_item_id) filter (where s.source_item_id is not null), '[]') as items
    from this_week w
    left join public_record.schedule_item s on s.body_id = 'us-house' and s.week = w.week and s.removed_at is null and not s.gone_from_file
    where w.week is not null
    group by w.week`;
  return row ?? null;
}

/**
 * @param search [string | null] a bill number in any spelling ("hr 2", "H.R.2") or words from its title
 * @return [Promise<TrackedBill[]>] the Congress's bills, most recently acted on first, at most `limit`
 */
export async function trackedBills({ congress, search, limit }: { congress: number; search: string | null; limit: number }, q: Sql = sql): Promise<TrackedBill[]> {
  const words = (search && searchText(search)) || null;
  const like = words && `%${words.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  // The page of bills is chosen first and each one's step looked up after: joined whole, the view's grouping runs over every bill.
  return q<TrackedBill[]>`
    with page as materialized (
      select b.id, b.identifier, coalesce(b.title, b.short_title) as title, b.status_text, last.date as last_action
      from public_record.bill b
      left join lateral (select max(a.date) as date from public_record.bill_action a where a.bill_id = b.id) last on true
      where b.session = ${String(congress)}
        and (${words}::text is null
             or regexp_replace(lower(b.identifier), '[^a-z0-9]', '', 'g') = regexp_replace(lower(${words}::text), '[^a-z0-9]', '', 'g')
             or b.title ilike ${like}::text or b.short_title ilike ${like}::text)
      order by last.date desc nulls last, b.id
      limit ${limit}
    )
    select id, identifier, title, (select step from public_record.bill_status s where s.bill_id = page.id) as step,
           (select step_name from public_record.bill_status s where s.bill_id = page.id) as "stepName",
           status_text as "statusText", last_action as "lastAction"
    from page
    order by last_action desc nulls last, id`;
}
