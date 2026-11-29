// What a member's page reads: who they are, four key numbers, and their voting record. Party-line and said-not-voted
// come from the database's views; this file only counts and pages through them.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type MemberProfile = {
  id: string; name: string; party: string | null; chamber: string | null; place: string | null;
  sitting: boolean; servingSince: string | null; nextElection: number | null;
  firstYear: number | null; lastYear: number | null;
  committees: { id: string; name: string }[];
};

export type MemberNumbers = {
  /** the latest Congress they voted in; the counts and shares are for it */
  congress: number | null;
  rollCalls: number; answered: number; votedPercent: number | null; withPartyPercent: number | null;
  againstStated: number; billsSponsored: number; becameLaw: number;
};

export type RecordRow = {
  voteId: string; date: string | null; question: string | null; bill: { id: string; identifier: string } | null;
  option: string;
  /** the source's own word for the outcome; empty where the source gives none */
  result: string | null;
  brokeWithParty: boolean; saidNotVoted: boolean; sourceId: string | null;
};

export type RecordFilter = "all" | "broke" | "flip";

/** @return [Promise<MemberProfile | null>] the member's latest seat, service and committees, or null for an id no one has */
export async function memberProfile(id: string, q: Sql = sql): Promise<MemberProfile | null> {
  const [row] = await q<MemberProfile[]>`
    with latest as (
      select t.party, b.name as chamber, j.name as place
      from public_record.term t
      join public_record.body b on b.id = t.body_id
      left join public_record.jurisdiction j on j.id = t.jurisdiction_id
      where t.person_id = ${id}
      order by t.start_date desc nulls last
      limit 1
    )
    select p.id, p.name, l.party, l.chamber, l.place,
           ms.person_id is not null as sitting, ms.serving_since as "servingSince", ms.next_election as "nextElection",
           (select extract(year from min(start_date::date))::int from public_record.term where person_id = p.id) as "firstYear",
           (select extract(year from max(end_date::date))::int from public_record.term where person_id = p.id) as "lastYear",
           coalesce((select json_agg(json_build_object('id', c.id, 'name', c.name) order by c.name)
                     from public_record.committee_membership cm
                     join public_record.committee c on c.id = cm.committee_id
                     where cm.person_id = p.id), '[]'::json) as committees
    from public_record.person p
    left join latest l on true
    left join public_record.member_service ms on ms.person_id = p.id
    where p.id = ${id}`;
  return row ?? null;
}

/** @return [Promise<MemberNumbers>] participation and with-party for their latest Congress, stated-position flips, and bills */
export async function memberNumbers(id: string, q: Sql = sql): Promise<MemberNumbers> {
  const [row] = await q<MemberNumbers[]>`
    with latest as (select max(congress) as congress from public_record.vote_participation where person_id = ${id}),
    took_part as (
      select sum(vp.roll_calls)::int as roll_calls, sum(vp.answered)::int as answered
      from public_record.vote_participation vp, latest
      where vp.person_id = ${id} and vp.congress = latest.congress
    )
    select latest.congress, coalesce(tp.roll_calls, 0) as "rollCalls", coalesce(tp.answered, 0) as answered,
           case when tp.roll_calls > 0 then round(100.0 * tp.answered / tp.roll_calls, 1)::float end as "votedPercent",
           (select w.percent from public_record.votes_with_party w where w.person_id = ${id} and w.congress = latest.congress)
             as "withPartyPercent",
           (select count(*)::int from editorial.said_not_voted s where s.person_id = ${id}) as "againstStated",
           (select count(*)::int from public_record.bill where sponsor_id = ${id}) as "billsSponsored",
           (select count(*)::int from public_record.bill where sponsor_id = ${id} and law_number is not null) as "becameLaw"
    from latest
    left join took_part tp on true`;
  return row!;
}

/** @return [Promise<{ rows: RecordRow[]; hasMore: boolean }>] one page of the roll calls they appear on, newest first */
export async function votingRecord(
  id: string, { filter, page, limit }: { filter: RecordFilter; page: number; limit: number }, q: Sql = sql,
): Promise<{ rows: RecordRow[]; hasMore: boolean }> {
  // Their own votes are gathered first (at most some thousands): left to itself, Postgres walks every roll call from the
  // newest back looking for them, which for a member of the 1840s took 3.3 s.
  const rows = await q<RecordRow[]>`
    with theirs as materialized (
      select vote_event_id, person_id, option from public_record.vote_position where person_id = ${id}
    )
    select ve.id as "voteId", ve.date, ve.question,
           case when b.id is null then null else json_build_object('id', b.id, 'identifier', b.identifier) end as bill,
           vp.option, ve.result,
           coalesce(not plv.with_party, false) as "brokeWithParty",
           exists (select 1 from editorial.said_not_voted s where s.person_id = vp.person_id and s.vote_event_id = ve.id)
             as "saidNotVoted",
           ve.source_id as "sourceId"
    from theirs vp
    join public_record.vote_event ve on ve.id = vp.vote_event_id
    left join public_record.bill b on b.id = ve.bill_id
    left join public_record.party_line_vote plv on plv.vote_event_id = ve.id and plv.person_id = vp.person_id
    where (${filter} = 'all'
           or (${filter} = 'broke' and plv.with_party = false)
           or (${filter} = 'flip' and exists (select 1 from editorial.said_not_voted s
                                              where s.person_id = vp.person_id and s.vote_event_id = ve.id)))
    order by ve.date desc nulls last, ve.time desc nulls last, ve.roll_number desc nulls last, ve.id desc
    limit ${limit + 1} offset ${(page - 1) * limit}`;
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}
