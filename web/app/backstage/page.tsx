import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackstagePlay } from "../../components/BackstagePlay.tsx";
import { BackstageCast, StripView } from "../../components/BackstageStrip.tsx";
import { SEASON } from "../../lib/backstage.ts";
import { mondayOf, shiftWeek } from "../../lib/calendar.ts";
import { filmedStrips, stripsOfWeek, stripSpan } from "../../lib/db/backstage.ts";
import { easternToday } from "../../lib/dates.ts";
import { SkitCards } from "../../components/SkitCards.tsx";
import styles from "./backstage.module.css";

export const metadata: Metadata = { title: "Backstage", description: "The studio crew's story, one strip a day." };

/** Backstage: the studio crew's story, a week of strips to a page, the newest first, then the cast. */
export default async function BackstagePage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const asked = (await searchParams).week;
  if (asked && !/^\d{4}-\d{2}-\d{2}$/.test(asked)) notFound();
  const today = easternToday(), span = await stripSpan(today);
  const monday = mondayOf(asked ?? span?.newest ?? today);
  const [strips, filmed] = await Promise.all([stripsOfWeek(monday, today), filmedStrips(today)]);
  const earlier = span && monday > mondayOf(span.first), later = span && monday < mondayOf(span.newest);

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">{`On air · ${SEASON}`}</span>
        <h1>Backstage</h1>
        <p className="lead">The studio crew’s story, one strip a day.</p>
        <p className="small">The crew are made-up characters. An AI writer drafts each strip. It posts unless a person stops it. Becs is our AI host.</p>
        <p className="small">We are continuing to develop our tools and make any adjustments to ensure the accuracy as well as the entertainment value of each video and the whole system.</p>
      </header>
      <BackstagePlay strips={strips} thisWeek={monday === mondayOf(today)} />
      {strips.map((s) => <StripView key={s.date} strip={s} />)}
      {strips.length === 0 && <p className="lead">{span ? "No strip was posted this week." : "The first strip has not been posted yet."}</p>}
      {(earlier || later) && (
        <nav aria-label="Weeks" className={styles.weeks}>
          {earlier && <a href={`/backstage?week=${shiftWeek(monday, -1)}`}>‹ The week before</a>}
          {later && <a href={`/backstage?week=${shiftWeek(monday, 1)}`}>The week after ›</a>}
        </nav>
      )}
      <SkitCards strips={filmed} />
      <section aria-labelledby="cast-h" className="member-section">
        <div className="section-head"><h2 id="cast-h">The crew</h2></div>
        <BackstageCast />
      </section>
    </div>
  );
}
