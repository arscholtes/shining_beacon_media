// What the On air pages read: a show's published episodes and rundown, roll calls a show page names, and the House's
// latest floor actions. The lineup is shows() in lib/db/record.ts.
import { sql } from "./client.ts";

type Sql = typeof sql;

/** A published episode; `edition` is Yea or Nay's house or senate, and `sources` how many documents it puts on screen. */
export type Episode = {
  id: string; title: string | null; dek: string | null; segment: string | null; published: string | null; url: string | null; youtubeId: string | null;
  edition: "house" | "senate" | null; sources: number;
};
export type Segment = { name: string; minutes: number; about: string };
export type RollCall = { id: string; date: string | null; yea: number | null; nay: number | null };
export type FloorAction = { actedAt: string; description: string | null; legisNum: string | null; billId: string | null; url: string | null };

/** @return [Promise<Episode[]>] the episodes published under the show's name, newest first; a draft has no published date */
export async function episodes(showName: string, q: Sql = sql): Promise<Episode[]> {
  return q<Episode[]>`
    select m.id, m.title, m.dek, m.segment, m.published, m.url, m.youtube_id as "youtubeId", e.edition,
      (select count(*) from editorial.episode_source s where s.media_id = m.id)::int as sources
    from editorial.media_item m left join editorial.episode e on e.media_id = m.id
    where m.show = ${showName} and m.kind = 'episode' and m.published is not null
    order by m.published desc nulls last, m.id`;
}

/** @return [Promise<Segment[]>] the show's rundown, segment by segment in order */
export async function rundown(showId: string, q: Sql = sql): Promise<Segment[]> {
  return q<Segment[]>`select name, minutes, about from editorial.show_segment where show_id = ${showId} order by position`;
}

/** @return [Promise<RollCall[]>] those of the roll calls named that the record holds, newest first, with their counts */
export async function rollCalls(ids: string[], q: Sql = sql): Promise<RollCall[]> {
  return q<RollCall[]>`select id, date, yea, nay from public_record.vote_event where id = any(${ids}::text[]) order by date desc, id desc`;
}

/** @return [Promise<FloorAction[]>] the House's `limit` latest floor actions, as the Clerk's feed gives them */
export async function floorActions(limit: number, q: Sql = sql): Promise<FloorAction[]> {
  return q<FloorAction[]>`
    select acted_at as "actedAt", description, legis_num as "legisNum", bill_id as "billId", url
    from public_record.floor_action where body_id = 'us-house'
    order by acted_at desc, source_action_id desc
    limit ${limit}`;
}
