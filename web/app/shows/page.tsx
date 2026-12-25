import { Epigraph } from "../../components/Epigraph.tsx";
import { ShowStatus } from "../../components/ShowStatus.tsx";
import { shows } from "../../lib/db/record.ts";
import styles from "./onair.module.css";

/** Our shows, built to the Watch design board: the lineup, each linked to its page. */
export default async function ShowsPage() {
  const lineup = await shows();
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">On air · Shining Beacon Media</span>
        <h1>{lineup.length} shows. Three branches. One record.</h1>
        <p className="lead">Every show reads from the source and puts it on screen: the bill text, the roll call, the order, the opinion. If we get something wrong, we correct it on air.</p>
        <nav aria-label="Watch" className={styles.actions}><a href="/live">Watch live</a><a href="/capitol-live">Capitol live: raw feeds</a><a href="/settings">Get show alerts</a></nav>
      </header>
      <section aria-labelledby="lineup-h" className="member-section">
        <div className="section-head"><h2 id="lineup-h">The lineup</h2></div>
        <div className={styles.lineup}>
          {lineup.map((s) => (
            <a key={s.id} href={`/shows/${s.id}`} className={styles.show}>
              <strong>{s.name}</strong><span>{s.covers}</span><ShowStatus show={s} />
            </a>
          ))}
        </div>
      </section>
      <Epigraph cite="U.S. Constitution · Article I, Section 5" text="Each House shall keep a Journal of its Proceedings, and from time to time publish the same…"
        gloss="The record is public by design. Our shows read it aloud." />
    </div>
  );
}
