// How the Congressional Wiki names its pages and lays out an entry's text.

const CONGRESS = /^congress-([1-9][0-9]*)$/;

export type Slug = { kind: "congress"; number: number } | { kind: "entry"; id: string };

/** @return [string] the address part for a Congress's page, "congress-29" */
export function congressSlug(number: number): string {
  return `congress-${number}`;
}

/** @return [Slug] a Congress when the address names one by number, otherwise a wiki entry's id */
export function readSlug(slug: string): Slug {
  const hit = CONGRESS.exec(slug);
  return hit ? { kind: "congress", number: Number(hit[1]) } : { kind: "entry", id: slug };
}

/** @return [string[]] an entry's text as paragraphs split on blank lines, each line break inside one read as a space */
export function paragraphs(text: string): string[] {
  return text.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
}
