// How a topic's page words its one dated fact.

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

/**
 * @param label [string] what the date is, as the editor wrote it, e.g. "Funding runs through"
 * @param date [string] the date, as YYYY-MM-DD
 * @param today [string] today in Eastern time, as YYYY-MM-DD
 * @return [string] the label, the date written out, and how far off it is
 */
export function keyDateLine(label: string, date: string, today: string): string {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  const away = days === 0 ? "today" : days === 1 ? "tomorrow" : days === -1 ? "yesterday" : days > 0 ? `${days} days from today` : `${-days} days ago`;
  return `${label} ${DATE.format(new Date(date))}, ${away}.`;
}
