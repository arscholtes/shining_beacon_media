// What the Statehouse page reads: the states with sitting legislators, a state's chambers, its statewide officers, and
// the mayors with a current term in it. Who holds each seat comes from seatedMembers in lib/db/floor.ts.
import { sql } from "./client.ts";
import type { StateEntry } from "../statehouse.ts";

type Sql = typeof sql;

export type Chamber = { id: string; name: string; classification: string | null };
export type Officer = { personId: string; name: string; office: string; party: string | null; since: string | null };
export type Mayor = { personId: string; name: string; place: string; until: string | null };

const STATE_LEVEL = ["state", "territory", "federal_district"];

/** @return [Promise<StateEntry[]>] the states, territories and District with a legislator sitting on the day, by name */
export async function legislatureStates(day: string, q: Sql = sql): Promise<StateEntry[]> {
  return q<StateEntry[]>`
    select j.id as division, j.name, regexp_replace(j.id, '^.*:', '') as code
    from public_record.jurisdiction j
    where j.type = any(${STATE_LEVEL}::text[])
      and exists (select 1 from public_record.body b join public_record.term t on t.body_id = b.id
                  where b.jurisdiction_id = j.id and b.branch = 'legislative' and b.id not like 'us-%'
                    and t.start_date <= ${day} and (t.end_date is null or ${day} < t.end_date))
    order by j.name`;
}

/** @return [Promise<Chamber[]>] the state's legislative bodies, the lower chamber first */
export async function chambers(division: string, q: Sql = sql): Promise<Chamber[]> {
  return q<Chamber[]>`
    select id, name, classification from public_record.body
    where jurisdiction_id = ${division} and branch = 'legislative'
    order by case classification when 'lower' then 1 when 'unicameral' then 2 when 'upper' then 3 else 4 end, id`;
}

/** @return [Promise<Officer[]>] the state's executive officers whose term covers the day, the Governor and Lieutenant Governor first */
export async function statewideOfficers(division: string, day: string, q: Sql = sql): Promise<Officer[]> {
  return q<Officer[]>`
    select p.id as "personId", p.name, t.office, t.party, t.start_date as since
    from public_record.term t
    join public_record.body b on b.id = t.body_id
    join public_record.person p on p.id = t.person_id
    where b.jurisdiction_id = ${division} and b.branch = 'executive'
      and (t.start_date is null or t.start_date <= ${day}) and (t.end_date is null or ${day} < t.end_date)
    order by t.office = 'Governor' desc, t.office = 'Lieutenant Governor' desc, t.office, p.name`;
}

/** @return [Promise<Mayor[]>] the mayors of places in the state whose term has not ended by the day, by place */
export async function mayors(division: string, day: string, q: Sql = sql): Promise<Mayor[]> {
  // The term's own place is matched, not the joined place's: matched on the join, Postgres scans every term once per place.
  return q<Mayor[]>`
    select p.id as "personId", p.name, j.name as place, t.end_date as until
    from public_record.term t
    join public_record.jurisdiction j on j.id = t.jurisdiction_id
    join public_record.person p on p.id = t.person_id
    where t.office = 'Mayor' and t.jurisdiction_id like ${division + "/%"}
      and (t.start_date is null or t.start_date <= ${day}) and (t.end_date is null or ${day} < t.end_date)
    order by j.name, p.name`;
}
