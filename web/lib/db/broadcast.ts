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
