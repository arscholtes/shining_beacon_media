// How a topic's page words its one dated fact and its timed ones, and the War Powers Resolution's clock those can start.
import { easternInstant, easternToday } from "./dates.ts";
import type { TopicFact } from "./db/topic.ts";
import { time } from "./floor.ts";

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

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

/** @return [string | null] a fact's or a notice's day, and its Eastern time when that is known; null for what is not known */
export function factWhen(fact: Pick<TopicFact, "day" | "clock">): string | null {
  if (!fact.day) return null;
  const day = DAY.format(new Date(fact.day));
  return fact.clock ? `${day}, ${time(`${fact.day}T${fact.clock}:00`)}` : day;
}

const HOURS_TO_REPORT = 48, DAYS_TO_END = 60;

export type WarPowersClock = {
  /** the moment the editor's fact gives for forces entering hostilities, in milliseconds */
  start: number;
  /** the moment the written report to Congress is due, in milliseconds */
  reportDue: number;
  /** the moment it was made, in milliseconds; null while no standing fact says it was */
  reported: number | null;
  /** the Eastern day the use of force must end by without Congress's approval, YYYY-MM-DD */
  endBy: string;
};

/**
 * The clock 50 U.S.C. 1543(a) and 1544(b) set: 48 hours to report, then 60 days from the report or from when it was due,
 * whichever is earlier.
 * @return [WarPowersClock | null] null when no fact marks forces entering hostilities
 */
export function warPowersClock(facts: TopicFact[]): WarPowersClock | null {
  const at = (step: TopicFact["step"]) => {
    const fact = facts.find((f) => f.step === step);
    return fact ? easternInstant(`${fact.day}T${fact.clock}:00`) : null;
  };
  const start = at("hostilities"), reported = at("report");
  if (start === null) return null;
  const reportDue = start + HOURS_TO_REPORT * 3_600_000;
  const from = easternToday(new Date(Math.min(reportDue, reported ?? reportDue)));
  return { start, reportDue, reported, endBy: new Date(Date.parse(from) + DAYS_TO_END * 86_400_000).toISOString().slice(0, 10) };
}
