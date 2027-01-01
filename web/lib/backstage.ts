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

/** How long the studio holds on the others' reactions after a line they react to. */
export const REACT_MS = 600;
/** The shortest a cut-off line stays up: long enough to see whose it was. */
const CUT_MIN_MS = 1500;

/** What the camera shows for a line: the whole group, or the one speaking and the one spoken to. */
export type Shot = { kind: "wide" } | { kind: "two"; who: string; to: string };
/** A line as the studio plays it: its shot, how long it is up, and how long the reactions hold after it. */
export type Beat = { line: Line; shot: Shot; ms: number; react: number };

const WIDE: Shot = { kind: "wide" };
const inShot = (shot: Shot, who: string) => shot.kind === "two" && (shot.who === who || shot.to === who);

/**
 * The first and last lines are on the wide shot. A line said to someone goes to the two of them, and the camera stays there
 * while one of the two speaks and for the line that cuts in; anyone else with no one to speak to is on the wide shot.
 * @return [Beat[]] each line with its shot and its timing
 */
export function beats(lines: Line[]): Beat[] {
  const made: Beat[] = [];
  lines.forEach((line, i) => {
    const before = made.at(-1);
    const shot: Shot = i === 0 || i === lines.length - 1 ? WIDE
      : before?.line.cut ? before.shot
      : line.to ? { kind: "two", who: line.who, to: line.to }
      : before && inShot(before.shot, line.who) ? before.shot
      : WIDE;
    const words = (line.says ?? line.does)!.split(/\s+/).length;
    const ms = line.cut ? Math.max(CUT_MIN_MS, words * 380) : sayMs(line);
    made.push({ line, shot, ms, react: line.reacts?.length ? REACT_MS : 0 });
  });
  return made;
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
