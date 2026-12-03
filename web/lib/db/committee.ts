// What a committee's page and the Floor's committee list read: the committee as its source gives it, its subcommittees,
// and who sits on it. Committee seats carry no dates, so the roster is the source's latest.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type CommitteePage = {
  id: string; name: string; chamber: string | null; bodyId: string | null;
  /** the chamber's state, two lower-case letters; us for Congress; null for a committee with no chamber */
  stateCode: string | null;
  parent: { id: string; name: string } | null;
  url: string | null;
  /** the source's own description of what the committee covers */
  jurisdiction: string | null;
  sourceId: string | null;
  subcommittees: { id: string; name: string }[];
};

export type CommitteeMember = {
  personId: string; name: string;
  /** the source's own word for their role, such as Chair or Ranking Member */
  role: string | null;
  /** majority or minority, where the source says */
  side: string | null;
  rank: number | null;
  party: string | null; place: string | null;
};

export type ChamberCommittee = { id: string; name: string; members: number; subcommittees: number };

/** @return [Promise<CommitteePage | null>] the committee, the committee it belongs to and its subcommittees, or null for an id no committee has */
export async function committeePage(id: string, q: Sql = sql): Promise<CommitteePage | null> {
  const [row] = await q<CommitteePage[]>`
    select c.id, c.name, b.name as chamber, c.body_id as "bodyId",
           case when parent.id is null then null else json_build_object('id', parent.id, 'name', parent.name) end as parent,
           c.url, c.jurisdiction_text as jurisdiction, c.source_id as "sourceId",
           coalesce((select json_agg(json_build_object('id', s.id, 'name', s.name) order by s.name, s.id)
                     from public_record.committee s where s.parent_id = c.id), '[]') as subcommittees,
           regexp_replace(b.jurisdiction_id, '^.*:', '') as "stateCode"
    from public_record.committee c
    left join public_record.body b on b.id = c.body_id
    left join public_record.committee parent on parent.id = c.parent_id
    where c.id = ${id}`;
  return row ?? null;
}

/** @return [Promise<CommitteeMember[]>] who sits on the committee: the majority by rank, then the minority, then anyone the source puts on neither side */
export async function committeeMembers(id: string, q: Sql = sql): Promise<CommitteeMember[]> {
  return q<CommitteeMember[]>`
    select m.person_id as "personId", p.name, m.role, m.party as side, m.rank, t.party, j.name as place
    from public_record.committee_membership m
    join public_record.person p on p.id = m.person_id
    left join lateral (
      select t.party, t.jurisdiction_id from public_record.term t where t.person_id = m.person_id order by t.start_date desc limit 1
    ) t on true
    left join public_record.jurisdiction j on j.id = t.jurisdiction_id
    where m.committee_id = ${id}
    order by case m.party when 'majority' then 1 when 'minority' then 2 else 3 end, m.rank nulls last, p.name, m.person_id`;
}

/** @return [Promise<ChamberCommittee[]>] the chamber's committees without their subcommittees, by name */
export async function chamberCommittees(bodyId: string, q: Sql = sql): Promise<ChamberCommittee[]> {
  return q<ChamberCommittee[]>`
    select c.id, c.name,
           (select count(*)::int from public_record.committee_membership m where m.committee_id = c.id) as members,
           (select count(*)::int from public_record.committee s where s.parent_id = c.id) as subcommittees
    from public_record.committee c
    where c.body_id = ${bodyId} and c.parent_id is null
    order by c.name, c.id`;
}
