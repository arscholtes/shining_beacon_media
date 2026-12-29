import { FloorScreen } from "../../components/FloorScreen.tsx";
import { Sources } from "../../components/Sources.tsx";
import { congressName } from "../../lib/bill.ts";
import { chamberStatuses, nextCongress } from "../../lib/db/home.ts";
import { floorActions } from "../../lib/db/onair.ts";
import { statusLine } from "../../lib/floor.ts";
import { FEEDS } from "../../lib/onair.ts";
import styles from "../shows/onair.module.css";
import { easternToday } from "../../lib/dates.ts";

const TIME = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** Capitol live, built to the CapitolLive design board: the raw floor feeds, opened on their own sites, beside whether each
 * chamber is sitting and the House's latest floor actions. */
export default async function CapitolLivePage() {
  const today = easternToday();
  const [chambers, actions, next] = await Promise.all([chamberStatuses(), floorActions(10), nextCongress(today)]);
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Raw feeds · no commentary</span>
        <h1>Capitol live</h1>
        <p className="lead">The House floor plays here, from the Clerk’s own channel. The Senate’s feed and C-SPAN open on their own sites. Beside them, whether each chamber is sitting and what the House did last.</p>
      </header>
      <FloorScreen />
      <div className={styles.two}>
        <section aria-labelledby="feeds-h" className="member-section">
          <div className="section-head"><h2 id="feeds-h">The feeds</h2></div>
          <div className={styles.feeds}>
            {FEEDS.map((f) => (
              <div key={f.name} className={styles.feed}>
                <span className="eyebrow">{f.by}</span><strong>{f.name}</strong><span className="small">{f.what}</span>
                <a className="button" href={f.url} rel="noreferrer">Open on their site ↗</a>
              </div>
            ))}
          </div>
        </section>
        <aside className={styles.aside} aria-labelledby="now-h">
          <span id="now-h" className="eyebrow blue">On the floor now</span>
          {chambers.map((c) => <p key={c.body} className="small"><strong>{c.name}</strong> · {statusLine(c)}</p>)}
          {actions.length > 0 && (
            <>
              <span className="eyebrow">House floor, latest first</span>
              <ol>{actions.map((a, i) => (
                <li key={i}><span className="mono">{TIME.format(new Date(`${a.actedAt}Z`))}</span>
                  <span>{a.billId ? <a href={`/bills/${a.billId}`}>{a.legisNum}</a> : a.legisNum} {a.description}</span></li>
              ))}</ol>
              <span className="small">Times are the Clerk’s, Eastern. Latest day: {DAY.format(new Date(`${actions[0]!.actedAt}Z`))}.</span>
            </>
          )}
          {next && <p className="small"><strong>Next:</strong> the {congressName(next.number)} convenes {DAY.format(new Date(next.startDate))}. <a href="/calendar">Full calendar</a></p>}
        </aside>
      </div>
      <Sources ids={["house-floor-day", "senate-floor-days"]} />
    </div>
  );
}
