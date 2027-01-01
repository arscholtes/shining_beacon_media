// Backstage, the studio crew's daily story: a strip as the page draws it. The strips are editorial.backstage_strip's.

/** How one of the others takes a line: who, and one of the reactions in reactions.json, which the studio draws. */
export type Reaction = { who: string; how: string };
/**
 * One line of a strip: who, by their id in crew.json or "becs", and what they say or do. It may also say who it is said to,
 * how up to two of the others take it, and that the next line cuts it off, when it ends on "—".
 */
export type Line = { who: string; says?: string; does?: string; to?: string; reacts?: Reaction[]; cut?: boolean };
export type Strip = {
  date: string; showId: string;
  /** the time in the studio, "10:29 a.m." */
  clock: string | null;
  /** the day's facts, in a line */
  today: string;
  lines: Line[];
  /** what the strip takes from the record, each with a page of the site or an official one off it */
  facts: { says: string; from: string }[];
  /** the skit's own video on YouTube, once it is up */
  youtubeId?: string | null;
};

const PEOPLE = 2, LINES = 3, ROOM = 190;

/** @return [Line[][]] the lines split into panels, in order: at most two people and three lines in each, and no more words than fit */
export function panels(lines: Line[]): Line[][] {
  const made: Line[][] = [];
  for (const line of lines) {
    const last = made.at(-1);
    const next = [...(last ?? []), line];
    const words = next.reduce((n, l) => n + (l.says ?? l.does)!.length, 0);
    if (last && new Set(next.map((l) => l.who)).size <= PEOPLE && next.length <= LINES && words <= ROOM) last.push(line);
    else made.push([line]);
  }
  return made;
}

/** @return [number] how long a line stays up over its speaker in the studio, in milliseconds: time to notice it, then to read it */
export function sayMs(line: Line): number {
  return Math.max(3000, 1200 + (line.says ?? line.does)!.split(/\s+/).length * 380);
}

/** The story's season, as every page of it says. */
export const SEASON = "Season 1: The New Congress";

/**
 * @param ahead [string | undefined] SKITS_AHEAD: "1" only on a machine that films skits before their day, and never on the live site
 * @return [string] the last day whose skit may be filmed, YYYY-MM-DD
 */
export function filmsUpTo(today: string, ahead: string | undefined): string {
  return ahead === "1" ? "9999-12-31" : today;
}
