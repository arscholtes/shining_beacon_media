// What the front page's lead rule reads: Congress's roll calls, new laws and published articles from the last 30 days, each
// with its importance step from editorial.importance. Whether a bill became law is bill_status's to say.
import { easternInstant, easternToday } from "../dates.ts";
import type { ArticleItem, FrontItem, LawItem, VoteItem, VoteKind } from "../front.ts";
import type { Writer } from "../writers.ts";
import { sql } from "./client.ts";

type Sql = typeof sql;

/** How far back the page looks. Only the last three days can lead; the rest fills the list under it. */
const DAYS = 30;

/** @return [string] an Eastern date and wall-clock time as an ISO instant; the start of the day when no time is recorded */
const instant = (date: string, time: string | null) => new Date(easternInstant(`${date}T${time ? time.slice(0, 5) : "00:00"}:00`)).toISOString();

type VoteRow = {
  id: string; billId: string | null; step: number; date: string; time: string | null; chamber: string; question: string | null;
  result: string | null; yea: number | null; nay: number | null; override: boolean; voteKind: VoteKind;
  identifier: string | null; title: string | null;
};
type LawRow = { id: string; step: number; date: string; identifier: string; title: string | null; lawNumber: string | null };
type ArticleRow = {
  id: string; billId: string | null; voteId: string; step: number; published: string; headline: string; summary: string;
  writer: Writer; editor: string | null;
};

// Each item's step is looked up one at a time, in a lateral subquery. As a plain join, Postgres works out the step of every
// roll call and bill on record first (0.1 s and 0.2 s on the whole record, against 6 ms and 13 ms); `offset 0` keeps it from
// folding the subquery back into that join.
/**
 * @param now [Date] the moment the page is drawn for
 * @return [FrontItem[]] every roll call in the House and Senate, bill that became law, and published article from the last 30
 *   days, in no particular order
 */
export async function frontItems(now: Date, q: Sql = sql): Promise<FrontItem[]> {
  const since = easternToday(new Date(now.getTime() - DAYS * 86_400_000));
  const [votes, laws, articles] = await Promise.all([
    q<VoteRow[]>`
      select ve.id, ve.bill_id as "billId", i.step, ve.date, ve.time, b.name as chamber, ve.question, ve.result, ve.yea, ve.nay,
             k.override, k.kind as "voteKind", bl.identifier, coalesce(bl.title, bl.short_title) as title
      from public_record.vote_event ve
      join public_record.body b on b.id = ve.body_id
      join public_record.vote_event_kind k on k.vote_event_id = ve.id
      cross join lateral (select step from editorial.importance where entity_type = 'vote_event' and entity_id = ve.id offset 0) i
      left join public_record.bill bl on bl.id = ve.bill_id
      where ve.body_id in ('us-house', 'us-senate') and ve.date >= ${since}`,
    q<LawRow[]>`
      select signed.bill_id as id, i.step, signed.date, bl.identifier, coalesce(bl.title, bl.short_title) as title, bl.law_number as "lawNumber"
      from (select bill_id, min(date) as date from public_record.bill_action
            where action_code in ('36000', '41000') and source_system = 'Library of Congress' group by bill_id) signed
      cross join lateral (select step from editorial.importance where entity_type = 'bill' and entity_id = signed.bill_id offset 0) i
      join public_record.bill bl on bl.id = signed.bill_id
      where signed.date >= ${since}`,
    q<ArticleRow[]>`
      select m.id, ve.bill_id as "billId", a.vote_event_id as "voteId", i.step, m.published, m.title as headline, m.dek as summary,
             a.writer, a.edited_by as editor
      from editorial.article a
      join editorial.media_item m on m.id = a.media_id
      cross join lateral (select step from editorial.importance where entity_type = 'article' and entity_id = m.id offset 0) i
      join public_record.vote_event ve on ve.id = a.vote_event_id
      where m.published is not null and m.published >= ${since}`,
  ]);
  return [
    ...votes.map(({ date, time, identifier, title, ...v }): VoteItem => ({
      kind: "vote", ...v, at: instant(date, time), bill: identifier ? { identifier, title } : null })),
    ...laws.map(({ date, identifier, title, ...l }): LawItem => ({ kind: "law", ...l, billId: l.id, at: instant(date, null), bill: { identifier, title } })),
    ...articles.map(({ published, ...a }): ArticleItem => ({ kind: "article", ...a, at: instant(published, null) })),
  ];
}
