// What the Congressional Wiki reads: every Congress that has begun with what the record holds for it, one Congress's
// members and roll calls, the roll calls taken on a day of the year, and the entries an editor has reviewed.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type CongressSummary = { number: number; startDate: string; endDate: string; members: number; bills: number; rollCalls: number };
export type CongressPage = { number: number; startDate: string; endDate: string; house: number; senate: number; bills: number; houseRollCalls: number; senateRollCalls: number };
export type CongressMember = { personId: string; name: string; chamber: string; party: string | null; place: string | null };
export type WikiRollCall = {
  id: string; chamber: string; congress: number; date: string | null;
  /** the question put, or for a vote with none (most of Voteview's) the source's description of the motion */
  question: string | null;
  result: string | null;
};
export type OnThisDayRollCall = Omit<WikiRollCall, "date"> & {
  /** always set: the roll calls are found by their date */
  date: string;
  yea: number | null; nay: number | null;
  /** the bill's identifier and short title, null when the record links the roll call to no bill */
  bill: string | null; billTitle: string | null;
  sourceId: string | null;
};
export type WikiEntry = { id: string; title: string; bodyMd: string; lastReviewed: string | null; reviewedBy: string };

/** @return [Promise<CongressSummary[]>] every Congress begun by the day, YYYY-MM-DD, newest first, with the record's counts for it */
export async function congresses(day: string, q: Sql = sql): Promise<CongressSummary[]> {
  return q<CongressSummary[]>`
    with members as (
      select tc.congress, count(distinct t.person_id)::int as n
      from public_record.term_congress tc join public_record.term t on t.id = tc.term_id
      where t.body_id in ('us-house', 'us-senate') group by tc.congress
    ),
    bills as (select session, count(*)::int as n from public_record.bill group by session),
    votes as (select congress, count(*)::int as n from public_record.vote_event group by congress)
    select c.number, c.start_date as "startDate", c.end_date as "endDate",
           coalesce(m.n, 0) as members, coalesce(b.n, 0) as bills, coalesce(v.n, 0) as "rollCalls"
    from public_record.congress c
    left join members m on m.congress = c.number
    left join bills b on b.session = c.number::text
    left join votes v on v.congress = c.number
    where c.start_date <= ${day}
    order by c.number desc`;
}

/** @return [Promise<CongressPage | null>] the Congress's dates with its members, bills and roll calls counted, or null for a number no Congress has */
export async function congressPage(number: number, q: Sql = sql): Promise<CongressPage | null> {
  const [row] = await q<CongressPage[]>`
    select c.number, c.start_date as "startDate", c.end_date as "endDate",
           (select count(distinct t.person_id)::int from public_record.term_congress tc join public_record.term t on t.id = tc.term_id
            where tc.congress = c.number and t.body_id = 'us-house') as house,
           (select count(distinct t.person_id)::int from public_record.term_congress tc join public_record.term t on t.id = tc.term_id
            where tc.congress = c.number and t.body_id = 'us-senate') as senate,
           (select count(*)::int from public_record.bill b where b.session = c.number::text) as bills,
           (select count(*)::int from public_record.vote_event v where v.congress = c.number and v.body_id = 'us-house') as "houseRollCalls",
           (select count(*)::int from public_record.vote_event v where v.congress = c.number and v.body_id = 'us-senate') as "senateRollCalls"
    from public_record.congress c where c.number = ${number}`;
  return row ?? null;
}

/** @return [Promise<CongressMember[]>] the Congress's members by chamber then seat, each with the party and seat of their term in it */
export async function congressMembers(number: number, q: Sql = sql): Promise<CongressMember[]> {
  return q<CongressMember[]>`
    select "personId", name, chamber, party, place from (
      select distinct on (b.name, t.person_id) t.person_id as "personId", p.name, b.name as chamber, t.party, j.name as place
      from public_record.term_congress tc
      join public_record.term t on t.id = tc.term_id
      join public_record.body b on b.id = t.body_id
      join public_record.person p on p.id = t.person_id
      left join public_record.jurisdiction j on j.id = t.jurisdiction_id
      where tc.congress = ${number} and t.body_id in ('us-house', 'us-senate')
      order by b.name, t.person_id, t.start_date desc
    ) members
    order by chamber, place, name`;
}

/** @return [Promise<WikiRollCall[]>] one page of the Congress's roll calls, in the order they were taken */
export async function congressRollCalls(number: number, { page, limit }: { page: number; limit: number }, q: Sql = sql): Promise<WikiRollCall[]> {
  return q<WikiRollCall[]>`
    select v.id, b.name as chamber, v.congress, v.date, coalesce(v.question, v.motion) as question, v.result
    from public_record.vote_event v join public_record.body b on b.id = v.body_id
    where v.congress = ${number}
    order by v.date nulls last, v.time nulls first, v.roll_number nulls last, v.id
    limit ${limit} offset ${(page - 1) * limit}`;
}

/**
 * @param monthDay [string] "MM-DD"
 * @param newest [boolean] newest first; otherwise the oldest first
 * @param before [string | undefined] only roll calls taken before this day, YYYY-MM-DD
 * @return [Promise<OnThisDayRollCall[]>] up to `limit` roll calls taken on the month and day, with their counts, bills and sources
 */
export async function onThisDay(monthDay: string, { limit, newest = false, before }: { limit: number; newest?: boolean; before?: string },
                                q: Sql = sql): Promise<OnThisDayRollCall[]> {
  return q<OnThisDayRollCall[]>`
    select v.id, b.name as chamber, v.congress, v.date, coalesce(v.question, v.motion) as question, v.result,
           v.yea, v.nay, bl.identifier as bill, coalesce(bl.title, bl.short_title) as "billTitle", v.source_id as "sourceId"
    from public_record.vote_event v join public_record.body b on b.id = v.body_id
    left join public_record.bill bl on bl.id = v.bill_id
    where substring(v.date from 6 for 5) = ${monthDay} ${before ? q`and v.date < ${before}` : q``}
    order by ${newest ? q`v.date desc, v.time desc nulls last, v.id desc` : q`v.date, v.time nulls first, v.id`}
    limit ${limit}`;
}

/** @return [Promise<WikiEntry | null>] the entry, once an editor has reviewed it; null for a draft or an id no entry has */
export async function wikiEntry(id: string, q: Sql = sql): Promise<WikiEntry | null> {
  const [row] = await q<WikiEntry[]>`
    select id, title, body_md as "bodyMd", last_reviewed as "lastReviewed", reviewed_by as "reviewedBy"
    from editorial.wiki_entry where id = ${id} and reviewed_by is not null`;
  return row ?? null;
}
