import { notFound } from "next/navigation";
import { NextGavel } from "../../components/NextGavel.tsx";
import { Sources } from "../../components/Sources.tsx";
import { mondayOf, shiftWeek, weekDays, weekHeading } from "../../lib/calendar.ts";
import { calendarWeek } from "../../lib/db/calendar.ts";
import { weekOnTheFloor } from "../../lib/db/floor.ts";
import { chamberStatuses } from "../../lib/db/home.ts";
import { nextGavel } from "../../lib/floor.ts";
import styles from "../search/tools.module.css";
import { easternToday } from "../../lib/dates.ts";

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const WEEK = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
const SHOWN = 5;

/** The calendar, built to the Calendar design board: a week of the chambers' sittings and roll calls, and the House's
 * list for that week. */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const asked = (await searchParams).week;
  if (asked && !/^\d{4}-\d{2}-\d{2}$/.test(asked)) notFound();
  const monday = mondayOf(asked ?? easternToday());
  const sunday = weekDays(monday)[6]!;
  const [days, list, chambers] = await Promise.all([calendarWeek(monday), weekOnTheFloor(sunday), chamberStatuses()]);
  const houseList = list && list.week === monday ? list : null;
  const gavel = nextGavel(chambers, new Date());

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Calendar · week of {WEEK.format(new Date(monday))}</span>
        <h1>{weekHeading(monday, easternToday())}</h1>
        <nav aria-label="Weeks" className={styles.pager}>
          <a href={`/calendar?week=${shiftWeek(monday, -1)}`}>‹ Previous week</a>
          <a href="/calendar">This week</a>
          <a href={`/calendar?week=${shiftWeek(monday, 1)}`}>Next week ›</a>
        </nav>
        {gavel && <NextGavel gavel={gavel} seconds from={null} />}
      </header>
      <section aria-label="The week" className={styles.week}>
        {days.map((d) => (
          <div key={d.date} className={styles.day}>
            <h3>{DAY.format(new Date(d.date)).toUpperCase()}</h3>
            {d.sittings.length === 0 && d.rollCalls.length === 0 && <span className="small">Neither chamber sat.</span>}
            <ul>
              {d.sittings.map((s, i) => (
                <li key={`s${i}`} className={styles.sitting}>{s.chamber} sat · {TIME.format(new Date(`${s.convenedAt}Z`))}{s.adjournedAt && `–${TIME.format(new Date(`${s.adjournedAt}Z`))}`}</li>
              ))}
              {d.rollCalls.slice(0, SHOWN).map((r) => <li key={r.id}><a href={`/votes/${r.id}`}>{r.question ?? "Roll call"}</a> · {r.chamber}{r.result && ` · ${r.result}`}</li>)}
            </ul>
            {d.rollCalls.length > SHOWN && <span className="small">and {d.rollCalls.length - SHOWN} more roll calls</span>}
          </div>
        ))}
      </section>
      <section aria-labelledby="list-h" className="member-section">
        <div className="section-head"><h2 id="list-h">The House’s list for the week</h2></div>
        {houseList && houseList.items.length > 0 ? (
          <ul className={styles.results}>{houseList.items.map((it, i) => (
            <li key={i}>{it.billId ? <a href={`/bills/${it.billId}`} className="mono">{it.legisNum}</a> : <span className="mono">{it.legisNum}</span>}<span>{it.title}</span></li>
          ))}</ul>
        ) : <p className="small">We hold no list from the House Majority Leader for this week.</p>}
      </section>
      <p className="small">Times are the chambers’ own, Eastern. State and local calendars are not loaded yet.</p>
      <Sources ids={["house-floor-day", "senate-floor-days", "house-floor-week", "house-clerk-votes", "senate-votes"]} />
    </div>
  );
}
