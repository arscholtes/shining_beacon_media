// The words for a chamber's floor status, and the floor's seat map. Whether a chamber is sitting is decided by
// public_record.chamber_status; this only phrases it.
import { congressName } from "./bill.ts";
import { easternInstant, easternStamp } from "./dates.ts";
import { partyRing, type Ring } from "./tone.ts";

export type ChamberStatus = {
  body: string; inSession: boolean;
  /** the source's local time, Eastern, as YYYY-MM-DDTHH:MM:SS */
  convenedAt: string; adjournedAt: string | null; nextConveneAt: string | null; nextIsProForma: boolean | null;
  /** the Senate Press Gallery's latest line, and its time, while its floor log decides; null otherwise */
  logAt: string | null; logSaid: string | null;
};

// The source's times carry no zone and are already Eastern, so they are read and printed as written.
const asWritten = (stamp: string) => new Date(`${stamp}Z`);
const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const TIME = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
/** @return [string] the day of an Eastern wall-clock time, "Mon, Dec 28" */
export const day = (stamp: string) => DAY.format(asWritten(stamp));
/** @return [string] the time of an Eastern wall-clock time, "1:57 AM ET" */
export const time = (stamp: string) => `${TIME.format(asWritten(stamp)).replace(/ /g, " ")} ET`;
const returnsAt = (stamp: string, proForma: boolean | null) => `${day(stamp)} at ${time(stamp)}${proForma ? " (pro forma)" : ""}`;
/** @return [string] a moment in milliseconds as Eastern words, "Wed, Dec 30 at 1:57 AM ET" */
export const momentText = (ms: number) => returnsAt(easternStamp(new Date(ms)), null);

/**
 * @param now [Date] the moment the line is for
 * @return [string] one sentence saying whether a chamber is sitting and when it returns. A chamber the Press Gallery's log
 *   has taken out is quoted in the Gallery's own words, which carry its return time. A return time that has passed is
 *   "due back, not yet confirmed": no source has yet said the chamber began sitting.
 */
export function statusLine(s: ChamberStatus, now: Date = new Date()): string {
  if (s.inSession) return `In session since ${time(s.convenedAt)}, ${day(s.convenedAt)}.`;
  if (s.logAt && s.logSaid) return `Out since ${time(s.logAt)}: “${s.logSaid}”`;
  if (!s.nextConveneAt) return "Not in session. No return time published.";
  const when = returnsAt(s.nextConveneAt, s.nextIsProForma);
  return s.nextConveneAt <= easternStamp(now) ? `Due back ${when}; not yet confirmed.` : `Not in session. Returns ${when}.`;
}

/** @return [string] a chamber's name in a word or two, "House" for "U.S. House of Representatives" */
export const chamberShort = (name: string) => name.replace(/^U\.S\. /, "").replace(/ of Representatives$/, "");

/** @return [string] a chamber's status in a few words for the one-line docket: "House in session", "Senate out, back Mon, Jan 4" */
export function shortStatus(s: ChamberStatus & { name: string }, now: Date = new Date()): string {
  const name = chamberShort(s.name);
  if (s.inSession) return `${name} in session`;
  if (!s.nextConveneAt || (s.logAt && s.logSaid)) return `${name} out`;
  return s.nextConveneAt <= easternStamp(now) ? `${name} due back ${day(s.nextConveneAt)}` : `${name} out, back ${day(s.nextConveneAt)}`;
}

/** A chamber's next return: its name, the moment in milliseconds, and that moment in the status line's words. */
export type Gavel = { name: string; at: number; when: string };

/** @return [Gavel | null] the soonest return still ahead among the chambers that are out; null when none has published one */
export function nextGavel(chambers: (ChamberStatus & { name: string })[], now: Date): Gavel | null {
  const ahead = chambers.flatMap((c) => {
    if (c.inSession || !c.nextConveneAt || (c.logAt && c.logSaid)) return [];
    const at = easternInstant(c.nextConveneAt);
    return at > now.getTime() ? [{ name: c.name, at, when: returnsAt(c.nextConveneAt, c.nextIsProForma) }] : [];
  });
  return ahead.sort((a, b) => a.at - b.at)[0] ?? null;
}

/** @return [string] a length of time as a clock reads it: "2d 03h 04m 05s", without the days when there are none */
export function clockText(ms: number, seconds: boolean): string {
  const s = Math.floor(ms / 1000), two = (n: number) => String(n).padStart(2, "0");
  const days = Math.floor(s / 86_400), hours = Math.floor(s / 3600) % 24;
  return `${days ? `${days}d ${two(hours)}` : hours}h ${two(Math.floor(s / 60) % 60)}m${seconds ? ` ${two(s % 60)}s` : ""}`;
}

/** @return [string | null] the moment `statusLine` speaks of, as the source wrote it: the sitting under way, the Press Gallery's line, or the return; null when no return time is published */
export function statusStamp(s: ChamberStatus): string | null {
  if (s.inSession) return s.convenedAt;
  if (s.logAt && s.logSaid) return s.logAt;
  return s.nextConveneAt;
}

/**
 * @param date [string] the day counted to, YYYY-MM-DD
 * @param today [string] the day counted from, YYYY-MM-DD
 * @return [number] whole days between them, and 0 once the day has come
 */
export function daysUntil(date: string, today: string): number {
  return Math.max(0, Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000));
}

/** @return [string | null] what to say of a chamber's latest roll call when it was taken before the sitting Congress began; null when it was not, or has no date on record */
export function oldVoteText(voted: string | null, sitting: { number: number; startDate: string }): string | null {
  if (!voted || voted >= sitting.startDate) return null;
  return `This chamber has held no roll call in the ${congressName(sitting.number)} yet. This one was taken before it began, so only members who served in both have an answer here.`;
}

/** @return [string] what the bill tracker says when it lists nothing: that a search found none, or that there are none yet */
export function noBillText(congress: number, search: string | null): string {
  return search ? `No bill of the ${congressName(congress)} matches “${search}”.` : `No bill of the ${congressName(congress)} is on record yet.`;
}

/** The chambers the floor shows, in the order of its tabs; a committee of one of these is listed on the floor. */
export const FLOOR_CHAMBERS = [
  { id: "us-house", level: "congress", label: "House", full: "U.S. House", source: "congress-legislators" },
  { id: "us-senate", level: "congress", label: "Senate", full: "U.S. Senate", source: "congress-legislators" },
  { id: "in-lower", level: "Indiana", label: "House", full: "Indiana House", source: "openstates" },
  { id: "in-upper", level: "Indiana", label: "Senate", full: "Indiana Senate", source: "openstates" },
] as const;

export type Seat = { x: number; y: number };
export type Seated = { personId: string; name: string; party: string | null; place: string | null };
/** A member seated for a state: its initials and name, and the day it joined the Union, null for D.C. and the territories */
export type StateSeated = Seated & { state: string | null; stateName: string | null; admitted: string | null };

// The design's drawing area for the half circle, in its own units.
export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 520;
const RING_ORDER: Ring[] = ["dem", "other", "rep"];

/** @return [{ rows: number; seat: number }] the design's rows and seat size for a chamber of `members` */
export function chamberShape(members: number): { rows: number; seat: number } {
  if (members > 200) return { rows: 12, seat: 15 };
  if (members > 75) return { rows: 6, seat: 32 };
  return { rows: 4, seat: 42 };
}

/**
 * @param count [number] seats to place
 * @param rows [number] rows of the half circle
 * @param size [number] a seat's width
 * @return [Seat[]] each seat's top-left corner, left to right around the half circle, front row first at each angle
 */
export function hemicycle(count: number, rows: number, size: number): Seat[] {
  const cx = MAP_WIDTH / 2, cy = MAP_HEIGHT - 80;
  const outer = Math.min(MAP_WIDTH / 2 - size, cy - size), inner = outer * 0.4;
  const radii = Array.from({ length: rows }, (_, i) => inner + ((outer - inner) * i) / (rows - 1));
  const total = radii.reduce((a, b) => a + b, 0);
  // Each row holds seats in proportion to its length; the back row takes what rounding leaves over.
  const perRow = radii.map((r) => Math.round((count * r) / total));
  perRow[rows - 1]! += count - perRow.reduce((a, b) => a + b, 0);
  const seats = radii.flatMap((r, row) => Array.from({ length: perRow[row]! }, (_, j) => {
    const angle = Math.PI * (1 - j / Math.max(1, perRow[row]! - 1));
    return { x: cx + r * Math.cos(angle) - size / 2, y: cy - r * Math.sin(angle) - size / 2, angle, row };
  }));
  // Seats sharing an angle go by row; their heights differ only by rounding on the flat spokes at either end.
  return seats.sort((a, b) => b.angle - a.angle || a.row - b.row).map(({ x, y }) => ({ x, y }));
}

/** @return [T[]] members in seat order: Democrats from the left, every other party, then Republicans, each by seat */
export function seatOrder<T extends Seated>(members: T[]): T[] {
  return [...members].sort((a, b) => RING_ORDER.indexOf(partyRing(a.party)) - RING_ORDER.indexOf(partyRing(b.party))
    || (a.place ?? "").localeCompare(b.place ?? "", "en", { numeric: true }) || a.name.localeCompare(b.name));
}

/**
 * The floor's order, which the statehouse's single-state chambers do not use: they keep `seatOrder`.
 * @return [T[]] members state by state in the order the states joined the Union, then the delegates by initials;
 *   within a state, by district number, then name
 */
export function stateOrder<T extends Seated & Pick<StateSeated, "state" | "admitted">>(members: T[]): T[] {
  return [...members].sort((a, b) => Number(a.admitted === null) - Number(b.admitted === null)
    || (a.admitted ?? "").localeCompare(b.admitted ?? "") || (a.state ?? "").localeCompare(b.state ?? "")
    || (a.place ?? "").localeCompare(b.place ?? "", "en", { numeric: true }) || a.name.localeCompare(b.name));
}

/**
 * "Find a member": which seats answer what the reader typed.
 * @param seats [T[]] the chamber's seats; their states' codes decide whether two letters name a state
 * @param typed [string] the search box's text
 * @return [(seat: T) => boolean] true for every seat when nothing is typed. Two letters that are the code of a state in
 *   the chamber match that state's seats and no others; anything else matches a name, place or state name containing
 *   it, in any case
 */
export function seatFinder<T extends Pick<StateSeated, "name" | "place" | "state" | "stateName">>(seats: T[], typed: string): (seat: T) => boolean {
  const needle = typed.trim().toLowerCase();
  if (!needle) return () => true;
  const code = (s: T) => s.state?.toLowerCase();
  if (/^[a-z]{2}$/.test(needle) && seats.some((s) => code(s) === needle)) return (s) => code(s) === needle;
  return (s) => [s.name, s.place, s.stateName].some((text) => text?.toLowerCase().includes(needle));
}

/**
 * How the floor seats a chamber: the House and the Senate state by state, each seat showing its state's initials; a
 * state's own chamber by party with none, since every seat is in the one state, as the statehouse page draws it.
 * @param level [string] the chamber's level in FLOOR_CHAMBERS: "congress", or the state's name
 * @param members [T[]] the chamber's seated members
 * @return [(T & { initials: string | null })[]] the members in seat order, each with the initials drawn on their seat
 */
export function floorSeating<T extends Seated & Pick<StateSeated, "state" | "admitted">>(
  level: (typeof FLOOR_CHAMBERS)[number]["level"], members: T[]): (T & { initials: string | null })[] {
  if (level === "congress") return stateOrder(members).map((m) => ({ ...m, initials: m.state }));
  return seatOrder(members).map((m) => ({ ...m, initials: null }));
}
