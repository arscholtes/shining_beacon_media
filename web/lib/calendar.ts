// How the calendar works out its weeks: Monday to Sunday, as YYYY-MM-DD.

const DAY_MS = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** @return [string] the Monday on or before the day, YYYY-MM-DD */
export function mondayOf(day: string): string {
  const ms = Date.parse(`${day}T00:00:00Z`);
  return iso(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY_MS);
}

/** @return [string] the Monday `weeks` weeks after (or before, when negative) the given Monday */
export function shiftWeek(monday: string, weeks: number): string {
  return iso(Date.parse(`${monday}T00:00:00Z`) + weeks * 7 * DAY_MS);
}

/** @return [string[]] the seven days of the week that starts on the Monday */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => iso(Date.parse(`${monday}T00:00:00Z`) + i * DAY_MS));
}
