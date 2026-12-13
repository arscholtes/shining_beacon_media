// What a bill's page reads: the bill as its source gives it, the step public_record.bill_status decides, every action, and
// the roll calls linked to it.
import { sql } from "./client.ts";
import type { VoteEntry } from "./home.ts";

type Sql = typeof sql;

export type BillPage = {
  id: string; identifier: string; congress: number | null; chamber: string | null;
  title: string | null; introducedAs: string | null; introduced: string | null;
  sponsor: { id: string; name: string; party: string | null; place: string | null } | null;
  /** cosponsors who have not withdrawn, and how many have */
  cosponsors: number; withdrawn: number;
  /** cosponsors who have not withdrawn, by their party in the bill's chamber on the day they signed on */
  cosponsorParties: Record<string, number>;
  step: number; stepName: string; statusText: string | null; lawNumber: string | null; url: string | null;
  /** the source's summary, as markup; the page shows it as plain text */
  summary: string | null;
  /** our editors' plain-English version, when one is written */
  plainSummary: string | null;
  sourceId: string | null;
};

export type BillAction = { date: string | null; time: string | null; recordedBy: string | null; description: string | null; rollCallUrl: string | null };

/** @return [Promise<BillPage | null>] the bill, its sponsor and cosponsors, and how far it has got, or null for an id no bill has */
export async function billPage(id: string, q: Sql = sql): Promise<BillPage | null> {
  const [row] = await q<BillPage[]>`
    with cosponsors as materialized (
      -- each cosponsor's party in this bill's chamber on the day they signed on, from their own term then
      select c.withdrawn, t.party
      from public_record.bill_cosponsor c
      join public_record.bill b on b.id = c.bill_id
      left join lateral (
        select t.party from public_record.term t
        where t.person_id = c.person_id and t.body_id = b.body_id
          and t.start_date <= coalesce(c.date, b.introduced) and coalesce(c.date, b.introduced) < t.end_date
        order by t.start_date desc limit 1
      ) t on true
      where c.bill_id = ${id}
    )
    select b.id, b.identifier, nullif(b.session, '')::int as congress, bd.name as chamber, b.title,
           case when regexp_replace(lower(b.short_title), '[^a-z0-9]', '', 'g') <> regexp_replace(lower(b.title), '[^a-z0-9]', '', 'g')
                then b.short_title end as "introducedAs",
           b.introduced,
           case when sp.id is null then null
                else json_build_object('id', sp.id, 'name', sp.name, 'party', st.party, 'place', st.place) end as sponsor,
           (select count(*)::int from cosponsors where withdrawn is null) as cosponsors,
           (select count(*)::int from cosponsors where withdrawn is not null) as withdrawn,
           coalesce((select json_object_agg(party, n) from (select party, count(*)::int as n from cosponsors
                                                            where withdrawn is null and party is not null group by party) parties), '{}'::json)
             as "cosponsorParties",
           s.step, s.step_name as "stepName", b.status_text as "statusText", b.law_number as "lawNumber", b.url,
           b.summary, b.plain_summary as "plainSummary", b.source_id as "sourceId"
    from public_record.bill b
    join public_record.bill_status s on s.bill_id = b.id
    left join public_record.body bd on bd.id = b.body_id
    left join public_record.person sp on sp.id = b.sponsor_id
    left join lateral (
      -- the sponsor's party and seat in this bill's chamber on the day they introduced it
      select t.party, j.name as place from public_record.term t
      left join public_record.jurisdiction j on j.id = t.jurisdiction_id
      where t.person_id = b.sponsor_id and t.body_id = b.body_id and t.start_date <= b.introduced and b.introduced < t.end_date
      order by t.start_date desc limit 1
    ) st on true
    where b.id = ${id}`;
  return row ?? null;
}

/** @return [Promise<BillAction[]>] every action the source lists for the bill, newest first, with the system that recorded it */
export async function billActions(id: string, q: Sql = sql): Promise<BillAction[]> {
  return q<BillAction[]>`
    select date, action_time as time, source_system as "recordedBy", description, roll_call_url as "rollCallUrl"
    from public_record.bill_action
    where bill_id = ${id}
    order by date desc nulls last, action_time desc nulls last, source_system, description`;
}

/** @return [Promise<VoteEntry[]>] the roll calls linked to the bill, newest first, with the source's own result and count */
export async function billVotes(id: string, q: Sql = sql): Promise<VoteEntry[]> {
  return q<VoteEntry[]>`
    select v.id, bd.name as chamber, v.date, v.question, v.result, v.yea, v.nay, v.not_voting as "notVoting",
           null::json as bill, v.url, v.source_id as "sourceId"
    from public_record.vote_event v
    join public_record.body bd on bd.id = v.body_id
    where v.bill_id = ${id}
    order by v.date desc nulls last, v.time desc nulls last, v.roll_number desc nulls last, v.id desc`;
}
