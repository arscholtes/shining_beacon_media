// The site's "today": the date in Eastern time, where Congress sits, not the server's UTC date. Daylight saving comes
// from the runtime's own time-zone data.

const EASTERN = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

/** @return [string] the date in Eastern time at the moment given, YYYY-MM-DD; now when none is given */
export function easternToday(now: Date = new Date()): string {
  return EASTERN.format(now);
}

const CLOCK = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** @return [string] the Eastern wall-clock time at the moment given, as the floor sources write theirs: YYYY-MM-DDTHH:MM:SS */
export function easternStamp(now: Date = new Date()): string {
  const part = Object.fromEntries(CLOCK.formatToParts(now).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}:${part.second}`;
}

/** @return [number] the moment, in milliseconds, of an Eastern wall-clock time as the floor sources write it: YYYY-MM-DDTHH:MM:SS */
export function easternInstant(stamp: string): number {
  const wall = Date.parse(`${stamp}Z`);
  const behind = (at: number) => at - Date.parse(`${easternStamp(new Date(at))}Z`);
  // The first guess can fall on the other side of a clock change, so the offset is read again where it lands.
  return wall + behind(wall + behind(wall));
}
