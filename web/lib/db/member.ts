// What a member's page reads: who they are, four key numbers, and their voting record. Party-line and said-not-voted
// come from the database's views; this file only counts and pages through them.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type MemberProfile = {
  id: string; name: string; party: string | null; chamber: string | null; place: string | null;
  sitting: boolean; servingSince: string | null; nextElection: number | null;
  firstYear: number | null; lastYear: number | null;
  committees: { id: string; name: string }[];
  /** the one portrait public_record.person_portrait picks for them, with what its credit line needs; null when there is none */
  portrait: Portrait | null;
};

export type Portrait = {
  /** unitedstates-images for an official photo, wikimedia-commons for a Commons file */
  sourceId: string;
  url: string;
  /** the page the credit links to */
  pageUrl: string;
  license: string; licenseUrl: string | null; author: string | null;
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
  const [[row], portrait] = await Promise.all([q<Omit<MemberProfile, "portrait">[]>`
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
    where p.id = ${id}`, portraitFor(id, q)]);
  return row ? { ...row, portrait } : null;
}

/** @return [Promise<Portrait | null>] the portrait public_record.person_portrait picks for the person, with what its credit line needs */
export async function portraitFor(personId: string, q: Sql = sql): Promise<Portrait | null> {
  const [row] = await q<Portrait[]>`
    select source_id as "sourceId", url, page_url as "pageUrl", license, license_url as "licenseUrl", author
    from public_record.person_portrait
    where person_id = ${personId}`;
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
  // Their own votes are gathered first, from ix_vote_position_person_vote alone: left to itself, Postgres walks every
  // roll call from the newest back looking for them, which for a member of the 1840s took 3.3 s. A filter on a
  // judgment then asks the view once, for this member's judged votes as a set, before the page is chosen. Asked a
  // vote at a time inside the paging, Postgres rescanned the member's whole record for every roll call on file:
  // page 1 of broke-with-party ran past 4 minutes for a member with 2,931 votes, and now takes 53 ms.
  const rows = await q<RecordRow[]>`
    with theirs as materialized (
      select vote_event_id, person_id, option from public_record.vote_position where person_id = ${id}
    ),
    judged as materialized (
      select vp.vote_event_id, vp.person_id, vp.option
      from theirs vp
      where (${filter} = 'all'
             or (${filter} = 'broke' and vp.vote_event_id in (select plv.vote_event_id from public_record.party_line_vote plv
                                                             where plv.person_id = ${id} and not plv.with_party))
             or (${filter} = 'flip' and vp.vote_event_id in (select s.vote_event_id from editorial.said_not_voted s
                                                            where s.person_id = ${id})))
    ),
    chosen as materialized (
      select vp.vote_event_id, vp.person_id, vp.option
      from judged vp
      join public_record.vote_event ve on ve.id = vp.vote_event_id
      order by ve.date desc nulls last, ve.time desc nulls last, ve.roll_number desc nulls last, ve.id desc
      limit ${limit + 1} offset ${(page - 1) * limit}
    )
    select ve.id as "voteId", ve.date, ve.question,
           case when b.id is null then null else json_build_object('id', b.id, 'identifier', b.identifier) end as bill,
           c.option, ve.result,
           exists (select 1 from public_record.party_line_vote plv
                   where plv.vote_event_id = c.vote_event_id and plv.person_id = c.person_id and not plv.with_party) as "brokeWithParty",
           exists (select 1 from editorial.said_not_voted s where s.person_id = c.person_id and s.vote_event_id = c.vote_event_id)
             as "saidNotVoted",
           ve.source_id as "sourceId"
    from chosen c
    join public_record.vote_event ve on ve.id = c.vote_event_id
    left join public_record.bill b on b.id = ve.bill_id
    order by ve.date desc nulls last, ve.time desc nulls last, ve.roll_number desc nulls last, ve.id desc`;
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}
