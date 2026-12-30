// What the White House pages read: who holds the two offices on a day, the bills the bill_status view says were sent to
// the President, the vetoes and override votes in the bills' Library of Congress histories, and the departments.
import { sql } from "./client.ts";
import { DEPARTMENTS } from "../whitehouse.ts";

type Sql = typeof sql;

export type OfficeHolder = { office: "President" | "Vice President"; personId: string; name: string; party: string | null; since: string | null };
export type SentBill = {
  id: string; identifier: string; title: string | null; presented: string | null;
  /** the source's latest action, in its own words */
  latestAction: string | null;
};
export type Veto = {
  id: string; identifier: string; title: string | null; congress: string; vetoed: string;
  overrides: { date: string; code: string; description: string }[];
};

/** @return [Promise<OfficeHolder[]>] the President, then the Vice President, whose terms cover the day, YYYY-MM-DD */
export async function officeHolders(day: string, q: Sql = sql): Promise<OfficeHolder[]> {
  return q<OfficeHolder[]>`
    select case t.body_id when 'us-president' then 'President' else 'Vice President' end as office,
           p.id as "personId", p.name, t.party, t.start_date as since
    from public_record.term t
    join public_record.person p on p.id = t.person_id
    where t.body_id in ('us-president', 'us-vice-president') and t.start_date <= ${day} and (t.end_date is null or ${day} < t.end_date)
    order by t.body_id = 'us-president' desc, t.start_date desc`;
}

/** @return [Promise<SentBill[]>] the Congress's bills that bill_status puts at "Sent to the President", newest presented first */
export async function sentToPresident(congress: number, q: Sql = sql): Promise<SentBill[]> {
  // Only presented bills are judged: joined whole, the view's grouping runs over every bill.
  return q<SentBill[]>`
    with presented as (
      select a.bill_id, max(a.date) as presented
      from public_record.bill b
      join public_record.bill_action a on a.bill_id = b.id
      where b.session = ${String(congress)} and a.action_code = '28000' and a.source_system = 'Library of Congress'
      group by a.bill_id
    )
    select b.id, b.identifier, coalesce(b.title, b.short_title) as title, p.presented, b.status_text as "latestAction"
    from presented p
    join public_record.bill b on b.id = p.bill_id
    where (select s.step from public_record.bill_status s where s.bill_id = p.bill_id) = 4
    order by p.presented desc, b.id`;
}

/** @return [Promise<Veto[]>] the `limit` latest bills with a veto in their Library of Congress history, each with its override votes, newest first */
export async function vetoes(limit: number, q: Sql = sql): Promise<Veto[]> {
  return q<Veto[]>`
    with vetoed as (
      select bill_id, min(date) as vetoed from public_record.bill_action
      where action_code = '31000' and source_system = 'Library of Congress'
      group by bill_id
    )
    select b.id, b.identifier, coalesce(b.title, b.short_title) as title, b.session as congress, v.vetoed,
           coalesce((select json_agg(json_build_object('date', o.date, 'code', o.action_code, 'description', o.description)
                                     order by o.date desc, o.action_code desc)
                     from public_record.bill_action o
                     where o.bill_id = b.id and o.source_system = 'Library of Congress'
                       and o.action_code in ('32000', '33000', '34000', '35000')), '[]') as overrides
    from vetoed v
    join public_record.bill b on b.id = v.bill_id
    order by v.vetoed desc, b.id
    limit ${limit}`;
}

/** @return [Promise<{ id: string; name: string }[]>] the executive departments the record holds, in the order of succession */
export async function departments(q: Sql = sql): Promise<{ id: string; name: string }[]> {
  const ids = DEPARTMENTS.map((d) => d.id);
  return q<{ id: string; name: string }[]>`
    select id, name from public_record.body where id = any(${ids}::text[]) order by array_position(${ids}::text[], id)`;
}
