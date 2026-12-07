// What the broadcast graphics read: one episode, with its show's rundown, its sources and its key facts. The episode
// record is written by sbm_data/editorial.py (scripts/episodes.py).
import type { BroadcastEpisode, EpisodeFact, EpisodeSource } from "../broadcast.ts";
import { sql } from "./client.ts";

type Sql = typeof sql;

/** @return [Promise<BroadcastEpisode | null>] the episode with its rundown, and its sources and key facts in rundown order; null when there is no such episode */
export async function episodeForBroadcast(id: string, q: Sql = sql): Promise<BroadcastEpisode | null> {
  const [episode] = await q<(Omit<BroadcastEpisode, "segments" | "sources" | "facts"> & { showId: string })[]>`
    select m.id, m.title, m.published, e.edition, b.identifier as "billIdentifier", e.question, e.hook, e.stake, e.ticker,
           e.show_id as "showId"
    from editorial.media_item m
    join editorial.episode e on e.media_id = m.id
    join public_record.bill b on b.id = e.bill_id
    where m.id = ${id}`;
  if (!episode) return null;
  const { showId, ...words } = episode;
  const segments = await q<{ name: string }[]>`select name from editorial.show_segment where show_id = ${showId} order by position`;
  const sources = await q<EpisodeSource[]>`
    select es.segment, es.publisher, es.title, es.url, es.dated
    from editorial.episode_source es join editorial.show_segment s on s.show_id = ${showId} and s.name = es.segment
    where es.media_id = ${id} order by s.position, es.position`;
  const facts = await q<EpisodeFact[]>`
    select f.segment, f.text, es.publisher, es.title, es.url
    from editorial.episode_fact f
    join editorial.episode_source es on es.media_id = f.media_id and es.position = f.source_position
    join editorial.show_segment s on s.show_id = ${showId} and s.name = f.segment
    where f.media_id = ${id} order by s.position, f.position`;
  return { ...words, segments: segments.map((s) => s.name), sources: [...sources], facts: [...facts] };
}

export type SavedDocument = { fetchId: number; publisher: string; title: string; url: string; dated: string | null };

/** @return [Promise<SavedDocument | null>] the document a segment shows on air, by editorial.episode_document; null when none of its documents is saved */
export async function savedDocument(episode: string, segment: string, q: Sql = sql): Promise<SavedDocument | null> {
  const [document] = await q<SavedDocument[]>`
    select fetch_id::int as "fetchId", publisher, title, url, dated
    from editorial.episode_document where media_id = ${episode} and segment = ${segment}`;
  return document ?? null;
}

/** @return [Promise<string | null>] where our saved copy is kept, when that download is some episode's on-air document; null for any other */
export async function savedCopy(fetchId: number, q: Sql = sql): Promise<string | null> {
  const [document] = await q<{ archivePath: string }[]>`
    select archive_path as "archivePath" from editorial.episode_document where fetch_id = ${fetchId} limit 1`;
  return document?.archivePath ?? null;
}
