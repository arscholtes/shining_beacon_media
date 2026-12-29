// What the War Monitor reads: the roll calls on the bills an editor has put in the war-powers topic, and the topics where
// an editor has recorded U.S. forces entering hostilities.
import { WAR_POWERS_TOPIC } from "../war-monitor.ts";
import { sql } from "./client.ts";
import type { VoteEntry } from "./home.ts";
import { topicPage, type TopicPage } from "./topic.ts";

/** @return [Promise<VoteEntry[] | null>] the roll calls on the war-powers topic's bills, newest first; null until the topic is opened */
export async function warPowersVotes(q: typeof sql = sql): Promise<VoteEntry[] | null> {
  const page = await topicPage(WAR_POWERS_TOPIC, q);
  return page ? page.votes : null;
}

/** @return [Promise<TopicPage[]>] each open topic with a standing fact that U.S. forces entered hostilities, the newest topic first */
export async function happeningNow(q: typeof sql = sql): Promise<TopicPage[]> {
  const ids = await q<{ id: string }[]>`
    select t.id from editorial.topic t
    where t.closed_at is null
      and exists (select 1 from editorial.topic_fact f where f.topic_id = t.id and f.withdrawn_at is null and f.war_powers_step = 'hostilities')
    order by t.opened_at desc, t.id`;
  return Promise.all(ids.map(async ({ id }) => (await topicPage(id, q))!));
}
