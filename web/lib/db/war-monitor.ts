// What the War Monitor reads from the record: the roll calls on the bills an editor has put in the war-powers topic.
import { WAR_POWERS_TOPIC } from "../war-monitor.ts";
import { sql } from "./client.ts";
import type { VoteEntry } from "./home.ts";
import { topicPage } from "./topic.ts";

/** @return [Promise<VoteEntry[] | null>] the roll calls on the war-powers topic's bills, newest first; null until the topic is opened */
export async function warPowersVotes(q: typeof sql = sql): Promise<VoteEntry[] | null> {
  const page = await topicPage(WAR_POWERS_TOPIC, q);
  return page ? page.votes : null;
}
