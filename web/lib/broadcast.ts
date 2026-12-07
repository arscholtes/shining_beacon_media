// What Yea or Nay's broadcast scenes show, worked out from an episode's record. The scenes are
// components/broadcast/YeaOrNay.tsx, and lib/db/broadcast.ts reads the record.

export type EpisodeSource = { segment: string; publisher: string; title: string; url: string; dated: string | null };
export type EpisodeFact = { segment: string; text: string; publisher: string; title: string; url: string };
export type BroadcastEpisode = {
  id: string; title: string | null; published: string | null; edition: string; billIdentifier: string;
  question: string; hook: string | null; stake: string | null; ticker: string | null;
  /** the show's rundown, segment names in order */
  segments: string[];
  /** in rundown order, then the order they were added */
  sources: EpisodeSource[];
  facts: EpisodeFact[];
};

/** The scenes the pilot records with, each a page at /broadcast/yea-or-nay/<scene>. */
export const SCENES = ["open", "host", "desk", "end", "thumb", "document"] as const;
export type SceneName = (typeof SCENES)[number];

/** @return [EpisodeSource | null] the first document the episode shows in a segment, or null when it shows none */
export function documentFor(episode: BroadcastEpisode, segment: string): EpisodeSource | null {
  return episode.sources.find((s) => s.segment === segment) ?? null;
}

/** @return [string | null] "Source: <title>, <publisher>, <date>" for the segment's first document, or null when it has none */
export function sourceLine(episode: BroadcastEpisode, segment: string): string | null {
  const shown = documentFor(episode, segment);
  return shown && `Source: ${[shown.title, shown.publisher, shown.dated].filter(Boolean).join(", ")}`;
}

/** @return [EpisodeFact[]] the segment's key facts, at most the three the Desk scene has room for */
export function factsFor(episode: BroadcastEpisode, segment: string): EpisodeFact[] {
  return episode.facts.filter((f) => f.segment === segment).slice(0, 3);
}

/** @return [string] a key fact with the document it comes from */
export function factLine(fact: EpisodeFact): string {
  return `${fact.text} (${fact.title}, ${fact.publisher})`;
}

/** @return [string] one line of the end card's sources: "<publisher> · <title>, <date>" */
export function sourceItem(source: EpisodeSource): string {
  return `${source.publisher} · ${source.title}${source.dated ? `, ${source.dated}` : ""}`;
}

/** @return [1 | 2] the frame's scale: 2 for a 4K canvas when the address asks for it, otherwise 1 */
export function frameScale(value: string | string[] | undefined): 1 | 2 {
  return value === "2" ? 2 : 1;
}
