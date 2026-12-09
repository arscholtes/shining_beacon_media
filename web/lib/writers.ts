// The writer agents' articles: who writes, what a draft and its fact sheet hold, and the label every article carries.
// sbm_data/writers.py builds the fact sheet and checks the draft; this file only shows them.

/** The writers, by the key a draft names, and the person whose style each writes in. */
export const WRITERS = {
  franklin: "Benjamin Franklin", lincoln: "Abraham Lincoln", wells: "Ida B. Wells", twain: "Mark Twain",
  douglass: "Frederick Douglass", bly: "Nellie Bly",
  madison: "James Madison", addams: "Jane Addams", muir: "John Muir", whitman: "Walt Whitman",
} as const;
export type Writer = keyof typeof WRITERS;

export type Draft = {
  writer: Writer; headline: string; summary: string;
  /** the article, paragraphs separated by a blank line */
  body: string;
  sources: { says: string; fact: string }[];
};
export type FactSheet = {
  story: { kind: string; id: string };
  facts: { id: string; label: string; value: string | number; source: string }[];
  people: { name: string; party: string | null; place: string | null; answer: string }[];
};

/**
 * @param writer [Writer] whose style the draft is in
 * @param editor [string | null] the person who edited it; null until someone has
 * @return [string] the line on the card and the article: that an AI wrote the draft, and who edited it once someone did
 */
export function articleLabel(writer: Writer, editor: string | null): string {
  return `Drafted by an AI writer in the style of ${WRITERS[writer]}, from the public record.${editor ? ` Edited by ${editor}.` : ""}`;
}
