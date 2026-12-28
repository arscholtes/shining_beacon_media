"use client";
import { clockText, momentText } from "../lib/floor.ts";
import type { WarPowersClock } from "../lib/topic.ts";
import styles from "./TopicFacts.module.css";
import { useNow } from "./useNow.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const LAW = "https://www.law.cornell.edu/uscode/text/50";

/** The War Powers Resolution's clock for one use of force: the time left to report to Congress, and the day force must end by.
 * Both moments are in words; the ticking digits are for the eye only. `asOf` is the server's time, so the page is right before any
 * script runs. */
export function ReportClock({ clock, asOf }: { clock: WarPowersClock; asOf: number }) {
  const { now, still } = useNow(clock.reportDue, asOf);
  const { start, reportDue, reported } = clock;
  return (
    <div className={styles.law}>
      {reported !== null ? <p><b>Reported to Congress</b> {momentText(reported)}.</p> : now >= reportDue ? (
        <p><b>The 48 hours are up.</b> The president’s written report to Congress was due {momentText(reportDue)}. We have not confirmed that it was made.</p>
      ) : (
        <>
          <span className={styles.digits} aria-hidden="true">{clockText(reportDue - now, !still)}</span>
          <p>left for the president to report to Congress in writing. Due <b>{momentText(reportDue)}</b>.</p>
        </>
      )}
      <p className={styles.counted}>The law gives 48 hours from when forces enter hostilities. We count from {momentText(start)}.</p>
      <a href={`${LAW}/1543`} rel="noreferrer">50 U.S.C. 1543(a)</a>
      <p>The use of force must end by <b>{DATE.format(new Date(clock.endBy))}</b>, 60 days later, unless Congress approves it or extends the time. The president can certify a need for up to 30 more days to withdraw.</p>
      <a href={`${LAW}/1544`} rel="noreferrer">50 U.S.C. 1544(b)</a>
    </div>
  );
}
