// The studios' crew, from crew.json: made-up characters, each with a name, a job and one look, who work in one studio at a
// time and take days off. The Backstage strips cast the same people.
import type { Strip } from "./backstage.ts";
import roster from "./crew.json";
import { DESK_SPOT, FLOOR_SPOTS, type Look, RIG_SPOT, STUDIOS } from "./studios.ts";

/** How a person is drawn: the tool they work with, or crossing the floor with a cable. */
export type Figure = "camera" | "boom" | "ladder" | "producer" | "director" | "walker" | "desk";

export type Person = {
  id: string; name: string; full: string; job: string; figure: Figure; look: Look;
  /** the show whose studio they usually work in; null for someone who covers or wanders */
  studio: string | null;
  /** their days off, 0 for Sunday */
  off: number[];
  /** the person whose days off they work, in that person's studio */
  covers?: string;
  /** set for someone who works in a different studio each day, through all seven */
  wanders?: boolean;
  /** what the story says of them; left out for someone it has not told of yet */
  about?: string;
};

export const CREW = roster as Person[];
const SHOWS = Object.keys(STUDIOS);

/** @return [string] the label under a person: "Dot - Floor Director" */
export const tag = (p: { name: string; job: string }): string => `${p.name} - ${p.job}`;

/** @return [string | null] the show whose studio a person works in on a day, YYYY-MM-DD; null when they are off */
export function studioOn(person: Person, day: string): string | null {
  const at = new Date(`${day}T00:00:00Z`), weekday = at.getUTCDay();
  if (person.covers) {
    const covered = CREW.find((p) => p.id === person.covers)!;
    return covered.off.includes(weekday) ? covered.studio : null;
  }
  if (person.off.includes(weekday)) return null;
  if (!person.wanders) return person.studio;
  // One studio further each week as well as each day, or a wanderer's days off would always fall on the same studios.
  const days = at.getTime() / 86_400_000;
  return SHOWS[(days + Math.floor(days / 7)) % SHOWS.length]!;
}

/** @return [Person[]] who works in a show's studio on a day */
export function shiftOn(showId: string, day: string): Person[] {
  return CREW.filter((p) => studioOn(p, day) === showId);
}

/** Someone on the floor and where they stand; `onCall` when they are there on a screen, from New York. */
export type CrewMember = { person: Person; at: number; onCall?: boolean };
/** One visit to a studio: who is working there and where they stand, who crosses it, where becs is, and whether it has the desk computer. */
export type Visit = { crew: CrewMember[]; walkers: Person[]; becsAt: number; rig: boolean };

/** @return [T[]] the list in a random order */
function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

/** The middle of the floor, where people talking stand, and how far apart they do: closer in a great room, where they are smaller. */
export const MIDDLE = 2740;
const apart = (showId: string) => (STUDIOS[showId]!.people ? 240 : 340);

/**
 * @param day [string] the date in Eastern time, YYYY-MM-DD
 * @param strip [Strip | null] the day's Backstage strip, whichever studio it is in: its cast stand together there, whoever's
 *   shift it was, and are in no other studio
 * @return [Visit] who is on the studio's floor, each at a different place, and where becs is
 */
export function pickVisit(showId: string, day: string, rand: () => number, strip: Strip | null = null): Visit {
  const rig = showId === "among-nations", APART = apart(showId);
  const cast = [...new Set(strip?.lines.map((l) => l.who))].filter((id) => id !== "becs").map((id) => CREW.find((p) => p.id === id)!);
  const away = (p: Person) => p.figure === "desk" && !rig;
  const here = strip?.showId === showId ? cast : [];
  const shift = shiftOn(showId, day).filter((p) => !cast.includes(p) || (p.figure === "desk" && rig && !here.includes(p)));
  // Someone with the cable who only crosses in the strip is sent across; one with something to say stands and says it.
  const crosses = (p: Person) => p.figure === "walker" && !(here.includes(p) && strip!.lines.some((l) => l.who === p.id && l.says));

  const talking = here.filter((p) => !crosses(p) && !(p.figure === "desk" && rig)), becsTalks = here.length > 0;
  const places = talking.length + (becsTalks ? 1 : 0), first = rig ? DESK_SPOT + APART + 80 : MIDDLE - ((places - 1) * APART) / 2;
  const together = Array.from({ length: places }, (_, i) => first + i * APART);
  const free = shuffled(FLOOR_SPOTS.filter((x) => (!rig || x !== RIG_SPOT) && together.every((t) => Math.abs(t - x) >= APART)), rand);

  const crew: CrewMember[] = [
    ...here.filter((p) => p.figure === "desk" && rig).map((person) => ({ person, at: DESK_SPOT })),
    ...talking.map((person, i) => ({ person, at: together[i]!, ...(away(person) && { onCall: true }) })),
    ...shift.filter((p) => !crosses(p)).map((person) => ({ person, at: person.figure === "desk" ? DESK_SPOT : free.pop()! })),
  ];
  return { crew, walkers: [...here, ...shift].filter(crosses), becsAt: becsTalks ? together.at(-1)! : free.pop()!, rig };
}

/** @return [string[]] the first names of everyone in a studio on a day, becs last */
export function peopleIn(showId: string, day: string, strip: Strip | null): string[] {
  const { crew, walkers } = pickVisit(showId, day, () => 0, strip);
  return [...crew.map((c) => c.person), ...walkers].map((p) => p.name).concat("Becs");
}

/**
 * Who crosses the floor with the cable next: the one whose turn it is, or the next who is not already on their way across.
 * @param people the shift's cable walkers
 * @param out the ids of those crossing now
 * @param turn how many crossings there have been
 * @return [Person | null] null while every one of them is on the floor
 */
export function nextAcross(people: Person[], out: ReadonlySet<string>, turn: number): Person | null {
  return people.map((_, i) => people[(turn + i) % people.length]!).find((p) => !out.has(p.id)) ?? null;
}
