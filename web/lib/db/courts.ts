// What the Courts pages read: the justices sitting on a day, one justice's service, and the courts of appeals with the
// states, territories and the District each covers.
import { sql } from "./client.ts";
import { portraitFor, type Portrait } from "./member.ts";

type Sql = typeof sql;

export type Justice = { personId: string; name: string; office: string; since: string | null; appointedBy: string | null };
export type JusticeRecord = Justice & { until: string | null; portrait: Portrait | null };
export type Circuit = { id: string; name: string; states: { id: string; name: string }[] };

/** @return [Promise<Justice[]>] the justices whose term covers the day, YYYY-MM-DD, the Chief Justice first, then by seniority */
export async function bench(day: string, q: Sql = sql): Promise<Justice[]> {
  return q<Justice[]>`
    select p.id as "personId", p.name, t.office, t.start_date as since, t.appointed_by as "appointedBy"
    from public_record.term t
    join public_record.person p on p.id = t.person_id
    where t.body_id = 'scotus' and t.start_date <= ${day} and (t.end_date is null or ${day} < t.end_date)
    order by t.office = 'Chief Justice' desc, t.start_date, p.name`;
}

/** @return [Promise<JusticeRecord | null>] the person's latest seat on the Supreme Court, or null if they never held one */
export async function justice(personId: string, q: Sql = sql): Promise<JusticeRecord | null> {
  const [[row], portrait] = await Promise.all([q<Omit<JusticeRecord, "portrait">[]>`
    select p.id as "personId", p.name, t.office, t.start_date as since, t.end_date as until, t.appointed_by as "appointedBy"
    from public_record.term t
    join public_record.person p on p.id = t.person_id
    where t.body_id = 'scotus' and t.person_id = ${personId}
    order by t.start_date desc
    limit 1`, portraitFor(personId, q)]);
  return row ? { ...row, portrait } : null;
}

/** @return [Promise<Circuit[]>] the courts of appeals, the numbered circuits in order then the rest, each with what it covers by name */
export async function circuits(q: Sql = sql): Promise<Circuit[]> {
  return q<Circuit[]>`
    select b.id, b.name,
           coalesce((select json_agg(json_build_object('id', j.id, 'name', j.name) order by j.name)
                     from public_record.court_coverage c join public_record.jurisdiction j on j.id = c.jurisdiction_id
                     where c.body_id = b.id), '[]') as states
    from public_record.body b
    where b.branch = 'judicial' and b.classification = 'appeals'
    order by nullif(substring(b.id from '^ca([0-9]+)$'), '')::int nulls last, b.id`;
}
