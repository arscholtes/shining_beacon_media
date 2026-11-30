// The site's "today": the date in Eastern time, where Congress sits, not the server's UTC date. Daylight saving comes
// from the runtime's own time-zone data.

const EASTERN = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

/** @return [string] the date in Eastern time at the moment given, YYYY-MM-DD; now when none is given */
export function easternToday(now: Date = new Date()): string {
  return EASTERN.format(now);
}
