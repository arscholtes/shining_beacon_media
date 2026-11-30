// What the calendar reads: each day of a week with the chambers' sittings and roll calls.
import { sql } from "./client.ts";
import { weekDays } from "../calendar.ts";

type Sql = typeof sql;

export type CalendarDay = {
  date: string;
  sittings: { chamber: string; convenedAt: string; adjournedAt: string | null }[];
  rollCalls: { id: string; chamber: string; question: string | null; result: string | null }[];
};

/** @return [Promise<CalendarDay[]>] the seven days of the week starting on the Monday, each with its sittings and roll calls in order */
export async function calendarWeek(monday: string, q: Sql = sql): Promise<CalendarDay[]> {
  const days = weekDays(monday);
  const [first, last] = [days[0]!, days[6]!];
  const [sittings, rolls] = await Promise.all([
    q<(CalendarDay["sittings"][number] & { day: string })[]>`
      select b.name as chamber, f.convened_at as "convenedAt", f.adjourned_at as "adjournedAt", substring(f.convened_at from 1 for 10) as day
      from public_record.floor_day f join public_record.body b on b.id = f.body_id
      where substring(f.convened_at from 1 for 10) between ${first} and ${last}
      order by f.convened_at, b.name`,
    q<(CalendarDay["rollCalls"][number] & { day: string })[]>`
      select v.id, b.name as chamber, coalesce(v.question, v.motion) as question, v.result, v.date as day
      from public_record.vote_event v join public_record.body b on b.id = v.body_id
      where v.date between ${first} and ${last}
      order by v.date, v.time nulls first, v.roll_number nulls last, v.id`,
  ]);
  return days.map((date) => ({
    date,
    sittings: sittings.filter((s) => s.day === date).map(({ day: _, ...s }) => s),
    rollCalls: rolls.filter((r) => r.day === date).map(({ day: _, ...r }) => r),
  }));
}
