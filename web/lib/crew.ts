// The studios' crew, from crew.json: made-up characters, each with a name, a job and one look, who work in one studio at a
// time and take days off. The Backstage strips cast the same people.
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

export type CrewMember = { person: Person; at: number };
/** One visit to a studio: who is working there and where they stand, who crosses it, where becs is, and whether it has the desk computer. */
export type Visit = { crew: CrewMember[]; walkers: Person[]; becsAt: number; rig: boolean };

/** @return [T[]] the list in a random order */
function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

/**
 * @param day [string] the date in Eastern time, YYYY-MM-DD
 * @return [Visit] the studio's shift for the day, each at a different free place, and becs at another
 */
export function pickVisit(showId: string, day: string, rand: () => number): Visit {
  const shift = shiftOn(showId, day), rig = showId === "among-nations";
  const spots = shuffled(FLOOR_SPOTS.filter((x) => !rig || x !== RIG_SPOT), rand);
  const crew = shift.filter((p) => p.figure !== "walker").map((person) => ({ person, at: person.figure === "desk" ? DESK_SPOT : spots.pop()! }));
  return { crew, walkers: shift.filter((p) => p.figure === "walker"), becsAt: spots.pop()!, rig };
}
