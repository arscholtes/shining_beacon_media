// What a topic's tab and page read: the topics an editor has opened, and for one topic its bills and their roll calls
// as the record has them. Which bills belong to a topic is editorial.topic_bill's; everything else is the record's.
import { sql } from "./client.ts";
import type { VoteEntry } from "./home.ts";

type Sql = typeof sql;

export type TopicTab = { id: string; name: string; kicker: string | null };
export type Topic = TopicTab & {
  line: string | null;
  /** the topic's one dated fact: the date, what it is, and the link it comes from; all three or none */
  keyDate: string | null; keyDateLabel: string | null; keyDateSource: string | null;
  closed: boolean;
};
export type TopicBill = {
  id: string; identifier: string; title: string | null; lawNumber: string | null;
  /** where the bill stands, in its record's words */
  statusText: string | null;
  step: number; stepName: string;
  /** the day of its newest step */
  lastAction: string | null;
};
export type TopicPage = { topic: Topic; bills: TopicBill[]; votes: VoteEntry[] };

/** @return [Promise<TopicTab[]>] the topics that are open, in the order they were opened */
export async function openTopics(q: Sql = sql): Promise<TopicTab[]> {
  return q<TopicTab[]>`select id, name, kicker from editorial.topic where closed_at is null order by opened_at, id`;
}

/**
 * @param id [string] a topic's id
 * @return [Promise<TopicPage | null>] the topic, its bills with the newest step first, and the roll calls on those bills
 *   with the newest first; null for a topic that was never opened
 */
export async function topicPage(id: string, q: Sql = sql): Promise<TopicPage | null> {
  const [topic] = await q<Topic[]>`
    select id, name, kicker, line, key_date as "keyDate", key_date_label as "keyDateLabel", key_date_source as "keyDateSource",
           closed_at is not null as closed
    from editorial.topic where id = ${id}`;
  if (!topic) return null;
  const ids = (await q<{ id: string }[]>`select bill_id as id from editorial.topic_bill where topic_id = ${id}`).map((row) => row.id);
  // bill_status is worked out for these bills only.
  const bills = await q<TopicBill[]>`
    select b.id, b.identifier, coalesce(b.short_title, b.title) as title, b.law_number as "lawNumber", b.status_text as "statusText",
           s.step, s.step_name as "stepName",
           (select max(a.date) from public_record.bill_action a where a.bill_id = b.id) as "lastAction"
    from public_record.bill b
    join public_record.bill_status s on s.bill_id = b.id and s.bill_id = any(${ids})
    where b.id = any(${ids})
    order by "lastAction" desc nulls last, b.id`;
  const votes = await q<VoteEntry[]>`
    select v.id, bd.name as chamber, v.date, v.question, v.result, v.yea, v.nay, v.not_voting as "notVoting",
           json_build_object('id', b.id, 'identifier', b.identifier, 'title', coalesce(b.short_title, b.title)) as bill,
           v.url, v.source_id as "sourceId"
    from public_record.vote_event v
    join public_record.bill b on b.id = v.bill_id
    join public_record.body bd on bd.id = v.body_id
    where v.bill_id = any(${ids})
    order by v.date desc nulls last, v.time desc nulls last, v.id desc`;
  return { topic, bills, votes };
}
