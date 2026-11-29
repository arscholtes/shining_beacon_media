// The words for a chamber's floor status. Whether it is sitting is decided by public_record.chamber_status; this only phrases it.

export type ChamberStatus = {
  body: string; inSession: boolean;
  /** the source's local time, Eastern, as YYYY-MM-DDTHH:MM:SS */
  convenedAt: string; adjournedAt: string | null; nextConveneAt: string | null; nextIsProForma: boolean | null;
};

// The source's times carry no zone and are already Eastern, so they are read and printed as written.
const asWritten = (stamp: string) => new Date(`${stamp}Z`);
const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const TIME = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
const day = (stamp: string) => DAY.format(asWritten(stamp));
const time = (stamp: string) => `${TIME.format(asWritten(stamp)).replace(/ /g, " ")} ET`;

/** @return [string] one sentence saying whether a chamber is sitting and when it returns */
export function statusLine(s: ChamberStatus): string {
  if (s.inSession) return `In session since ${time(s.convenedAt)}, ${day(s.convenedAt)}.`;
  if (!s.nextConveneAt) return "Not in session. No return time published.";
  return `Not in session. Returns ${day(s.nextConveneAt)} at ${time(s.nextConveneAt)}${s.nextIsProForma ? " (pro forma)" : ""}.`;
}

/**
 * @param date [string] the day counted to, YYYY-MM-DD
 * @param today [string] the day counted from, YYYY-MM-DD
 * @return [number] whole days between them, and 0 once the day has come
 */
export function daysUntil(date: string, today: string): number {
  return Math.max(0, Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000));
}
