// What one reader has told us: their districts, who and what they follow, and which alerts they want.
import { sql } from "./client.ts";

type Sql = typeof sql;
export type Followable = "person" | "show";

/** Replaces the districts a reader lives in. Only district ids are kept, never the address that found them. */
export async function saveLocation(userId: string, divisions: string[], q: Sql = sql): Promise<void> {
  await q`delete from reader.user_location where user_id = ${userId}`;
  if (divisions.length) await q`insert into reader.user_location (user_id, division_id) select ${userId}, unnest(${divisions}::text[])`;
}

/** @return [Promise<string[]>] the reader's district ids, sorted */
export async function locationOf(userId: string, q: Sql = sql): Promise<string[]> {
  const rows = await q<{ id: string }[]>`select division_id as id from reader.user_location where user_id = ${userId} order by 1`;
  return rows.map((r) => r.id);
}

/** Makes a reader's follows of one kind exactly `ids`. */
export async function setFollows(userId: string, kind: Followable, ids: string[], q: Sql = sql): Promise<void> {
  await q`delete from reader.follow where user_id = ${userId} and entity_type = ${kind} and entity_id <> all(${ids}::text[])`;
  if (ids.length) {
    await q`insert into reader.follow (user_id, entity_type, entity_id) select ${userId}, ${kind}, unnest(${ids}::text[])
            on conflict do nothing`;
  }
}

/** @return [Promise<string[]>] the ids of one kind a reader follows, sorted */
export async function followsOf(userId: string, kind: Followable, q: Sql = sql): Promise<string[]> {
  const rows = await q<{ id: string }[]>`select entity_id as id from reader.follow where user_id = ${userId} and entity_type = ${kind} order by 1`;
  return rows.map((r) => r.id);
}

/** Makes the alerts a reader gets by email exactly `eventTypes`. */
export async function setAlerts(userId: string, eventTypes: string[], q: Sql = sql): Promise<void> {
  await q`delete from reader.alert_pref where user_id = ${userId}`;
  if (eventTypes.length) await q`insert into reader.alert_pref (user_id, event_type, email) select ${userId}, unnest(${eventTypes}::text[]), true`;
}

/** @return [Promise<string[]>] the event types a reader wants emailed, sorted */
export async function alertsOf(userId: string, q: Sql = sql): Promise<string[]> {
  const rows = await q<{ id: string }[]>`select event_type as id from reader.alert_pref where user_id = ${userId} and email order by 1`;
  return rows.map((r) => r.id);
}
