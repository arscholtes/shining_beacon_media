// What the web app reads from the collectors' tables. It never writes to them.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type Legislator = {
  id: string; name: string; office: string; party: string | null; bodyId: string; division: string;
  district: string | null; startDate: string | null;
  /** false for someone elected who has not taken the seat yet */
  seated: boolean;
};

/** A show in the lineup; `published` is whether any episode of it is published. */
export type Show = { id: string; name: string; covers: string; published: boolean };

// Congress first, then the statehouse, the upper chamber before the lower.
const CHAMBER_ORDER = sql`case when t.body_id = 'us-house' then 1 when t.body_id = 'us-senate' then 2
                               when t.division like '%/sldl:%' then 4 else 3 end`;

/**
 * @param divisions [string[]] district ids, as reader.user_location keeps them
 * @param today [string] the date to judge "sitting" by, YYYY-MM-DD
 * @return [Promise<Legislator[]>] everyone holding or elected to a legislative seat for those districts
 */
export async function peopleFor(divisions: string[], today: string, q: Sql = sql): Promise<Legislator[]> {
  // A member who won re-election holds the seat and a term that has not begun; the seat they hold is the one row shown.
  return q<Legislator[]>`
    select * from (
      select distinct on (p.id, t.body_id) p.id, p.name, t.office, t.party, t.body_id, t.body_id as "bodyId", t.jurisdiction_id as division, t.district,
             t.start_date as "startDate", coalesce(t.start_date <= ${today}, true) as seated
      from public_record.term t
      join public_record.person p on p.id = t.person_id
      join public_record.body b on b.id = t.body_id
      where t.jurisdiction_id = any(${divisions}::text[]) and b.branch = 'legislative'
        and (t.end_date is null or t.end_date > ${today})
      order by p.id, t.body_id, seated desc, t.start_date
    ) t
    order by ${CHAMBER_ORDER}, seated desc, name`;
}

/** @return [Promise<{ id: string; name: string }[]>] the names of people a reader follows */
export async function namesOf(ids: string[], q: Sql = sql): Promise<{ id: string; name: string }[]> {
  return q<{ id: string; name: string }[]>`select id, name from public_record.person where id = any(${ids}::text[]) order by name`;
}

/** @return [Promise<Show[]>] our shows, in slate order, each saying whether an episode of it is published */
export async function shows(q: Sql = sql): Promise<Show[]> {
  return q<Show[]>`
    select s.id, s.name, s.covers,
      exists (select 1 from editorial.media_item m where m.show = s.name and m.kind = 'episode' and m.published is not null) as published
    from editorial.show s order by s.position`;
}
