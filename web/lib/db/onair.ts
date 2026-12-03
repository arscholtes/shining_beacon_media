// What the On air pages read: a show's published episodes and the House's latest floor actions. The lineup is shows()
// in lib/db/record.ts.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type Episode = { id: string; title: string | null; dek: string | null; segment: string | null; published: string | null; url: string | null; youtubeId: string | null };
export type FloorAction = { actedAt: string; description: string | null; legisNum: string | null; billId: string | null; url: string | null };

/** @return [Promise<Episode[]>] the episodes published under the show's name, newest first; a draft has no published date */
export async function episodes(showName: string, q: Sql = sql): Promise<Episode[]> {
  return q<Episode[]>`
    select id, title, dek, segment, published, url, youtube_id as "youtubeId"
    from editorial.media_item where show = ${showName} and kind = 'episode' and published is not null
    order by published desc nulls last, id`;
}

/** @return [Promise<FloorAction[]>] the House's `limit` latest floor actions, as the Clerk's feed gives them */
export async function floorActions(limit: number, q: Sql = sql): Promise<FloorAction[]> {
  return q<FloorAction[]>`
    select acted_at as "actedAt", description, legis_num as "legisNum", bill_id as "billId", url
    from public_record.floor_action where body_id = 'us-house'
    order by acted_at desc, source_action_id desc
    limit ${limit}`;
}
