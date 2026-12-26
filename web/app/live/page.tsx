import { ShowStatus } from "../../components/ShowStatus.tsx";
import { shows } from "../../lib/db/record.ts";
import styles from "../shows/onair.module.css";

/** Live, built to the Live design board. Nothing of ours is on air yet, so the page says so and points to the raw feeds
 * and the schedule. */
export default async function LivePage() {
  const lineup = await shows();
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Live</span>
        <h1>Nothing of ours is on air right now</h1>
        <p className="lead">When a show goes live, or a major vote is called, it plays here with the count on screen. Until then, the floor itself is live on the chambers’ own feeds.</p>
        <nav aria-label="Watch" className={styles.actions}><a href="/capitol-live">Capitol live: raw feeds</a><a href="/shows">All shows</a></nav>
      </header>
      <section aria-labelledby="sched-h" className="member-section">
        <div className="section-head"><h2 id="sched-h">When each show airs</h2></div>
        <div className={styles.lineup}>
          {lineup.map((s) => <a key={s.id} href={`/shows/${s.id}`} className={styles.show}><strong>{s.name}</strong><ShowStatus show={s} /></a>)}
        </div>
      </section>
    </div>
  );
}
