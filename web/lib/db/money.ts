// What the Money and elections page reads: the members-elect of the next Congress, and the Senate seats whose terms end
// on a day. Campaign money (finance_summary) is not loaded yet.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type MemberElect = { personId: string; name: string; chamber: string; party: string | null; place: string | null; newcomer: boolean };

/** @return [Promise<MemberElect[]>] the House and Senate terms beginning on the day, by chamber then seat; newcomer when no earlier term in either */
export async function membersElect(firstDay: string, q: Sql = sql): Promise<MemberElect[]> {
  return q<MemberElect[]>`
    select t.person_id as "personId", p.name, b.name as chamber, t.party, j.name as place,
           not exists (select 1 from public_record.term o where o.person_id = t.person_id and o.body_id in ('us-house', 'us-senate')
                       and o.start_date < t.start_date) as newcomer
    from public_record.term t
    join public_record.person p on p.id = t.person_id
    join public_record.body b on b.id = t.body_id
    left join public_record.jurisdiction j on j.id = t.jurisdiction_id
    where t.body_id in ('us-house', 'us-senate') and t.start_date = ${firstDay}
    order by b.name, j.name, p.name`;
}

/** @return [Promise<number>] the Senate terms sitting on the day that end on `endDay` */
export async function senateSeatsEnding(endDay: string, day: string, q: Sql = sql): Promise<number> {
  const [row] = await q<{ n: number }[]>`
    select count(*)::int as n from public_record.term
    where body_id = 'us-senate' and end_date = ${endDay} and start_date <= ${day} and ${day} < end_date`;
  return row!.n;
}
