// What a topic's tab and page read: the topics an editor has opened, and for one topic what is known about it, its bills
// and their roll calls. Which bills belong to a topic and what is known are the editor's; everything else is the record's.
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
export type TopicFact = {
  id: number;
  /** when it happened, Eastern: the day, and the time (HH:MM) when it is known. A fact with no day says what is not known. */
  day: string | null; clock: string | null;
  says: string;
  /** who says so and the link; both null for what is not known */
  saidBy: string | null; source: string | null;
  /** the moment the War Powers Resolution counts from, when the fact is one */
  step: "hostilities" | "report" | null;
};
/** A U.S. government office's own notice: its title word for word, and when it was published, Eastern; clock is null when only the day is given. */
export type Notice = { url: string; title: string; office: string; day: string; clock: string | null };
export type Official = {
  /** the newest first */
  notices: Notice[];
  /** each office we ask, the last moment it answered, in milliseconds, or null when it never has, and its own page for readers */
  offices: { name: string; answered: number | null; page: string }[];
};
export type TopicPage = {
  topic: Topic; bills: TopicBill[]; votes: VoteEntry[]; facts: TopicFact[];
  /** the government notices that name the topic; null when an editor has set no words to watch for */
  official: Official | null;
};

const NOTICES_LISTED = 12;

/** @return [Promise<TopicTab[]>] the topics that are open, in the order they were opened */
export async function openTopics(q: Sql = sql): Promise<TopicTab[]> {
  return q<TopicTab[]>`select id, name, kicker from editorial.topic where closed_at is null order by opened_at, id`;
}

/** @return [Promise<Official>] the newest notices naming the topic, and when each office last answered */
async function officialWord(topicId: string, q: Sql): Promise<Official> {
  const [notices, offices] = await Promise.all([
    q<Notice[]>`
      select n.url, n.title, s.name as office, n.day, n.clock
      from editorial.topic_notice n join public_record.source s on s.id = n.source_id
      where n.topic_id = ${topicId}
      order by n.day desc, n.clock desc nulls last, n.url limit ${NOTICES_LISTED}`,
    q<Official["offices"]>`
      select s.name, (extract(epoch from l.requested_at) * 1000)::float8 as answered, s.url as page
      from public_record.source s
      left join lateral (select f.requested_at from public_record.fetch_log f where f.source_id = s.id and f.status in (200, 304)
                         order by f.requested_at desc, f.id desc limit 1) l on true
      where s.id like 'official-%' order by s.name`,
  ]);
  return { notices, offices };
}

/**
 * @param id [string] a topic's id
 * @return [Promise<TopicPage | null>] the topic, its bills with the newest step first, the roll calls on those bills with
 *   the newest first, its standing facts newest first, and the government notices that name it; null for a topic that was never opened
 */
export async function topicPage(id: string, q: Sql = sql): Promise<TopicPage | null> {
  const [found] = await q<(Topic & { watching: boolean })[]>`
    select id, name, kicker, line, key_date as "keyDate", key_date_label as "keyDateLabel", key_date_source as "keyDateSource",
           closed_at is not null as closed, watch_words is not null as watching
    from editorial.topic where id = ${id}`;
  if (!found) return null;
  const { watching, ...topic } = found;
  const ids = (await q<{ id: string }[]>`select bill_id as id from editorial.topic_bill where topic_id = ${id}`).map((row) => row.id);
  // bill_status is worked out for these bills only.
  const bills = await q<TopicBill[]>`
    select b.id, b.identifier, coalesce(b.title, b.short_title) as title, b.law_number as "lawNumber", b.status_text as "statusText",
           s.step, s.step_name as "stepName",
           (select max(a.date) from public_record.bill_action a where a.bill_id = b.id) as "lastAction"
    from public_record.bill b
    join public_record.bill_status s on s.bill_id = b.id and s.bill_id = any(${ids})
    where b.id = any(${ids})
    order by "lastAction" desc nulls last, b.id`;
  const votes = await q<VoteEntry[]>`
    select v.id, bd.name as chamber, v.date, v.question, v.result, v.yea, v.nay, v.not_voting as "notVoting",
           json_build_object('id', b.id, 'identifier', b.identifier, 'title', coalesce(b.title, b.short_title)) as bill,
           v.url, v.source_id as "sourceId"
    from public_record.vote_event v
    join public_record.bill b on b.id = v.bill_id
    join public_record.body bd on bd.id = v.body_id
    where v.bill_id = any(${ids})
    order by v.date desc nulls last, v.time desc nulls last, v.id desc`;
  const facts = await q<TopicFact[]>`
    select id::int, day, clock, says, said_by as "saidBy", source_url as source, war_powers_step as step
    from editorial.topic_fact where topic_id = ${id} and withdrawn_at is null
    order by day desc nulls last, clock desc nulls last, id desc`;
  return { topic, bills, votes, facts, official: watching ? await officialWord(id, q) : null };
}
