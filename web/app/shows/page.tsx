import { Epigraph } from "../../components/Epigraph.tsx";
import { ShowLineup } from "../../components/ShowLineup.tsx";
import { shows } from "../../lib/db/record.ts";
import { SHOW_FONTS } from "./fonts.ts";
import styles from "./onair.module.css";

/** Our shows, built to the Watch design board: the lineup, one show to a screen over its studio, each linked to its page. */
export default async function ShowsPage() {
  const lineup = await shows();
  return (
    <div className={`wide ${styles.page} ${SHOW_FONTS}`}>
      <header>
        <span className="eyebrow blue">On air · Shining Beacon Media</span>
        <h1>{lineup.length} shows. Three branches. One record.</h1>
        <p className="lead">Every show reads from the source and puts it on screen: the bill text, the roll call, the order, the opinion. If we get something wrong, we correct it on air.</p>
        <nav aria-label="Watch" className={styles.actions}><a href="/live">Watch live</a><a href="/backstage">Backstage</a><a href="/capitol-live">Capitol live: raw feeds</a><a href="/settings">Get show alerts</a></nav>
      </header>
      <section aria-labelledby="lineup-h" className="member-section">
        <div className="section-head"><h2 id="lineup-h">The lineup</h2></div>
        <ShowLineup lineup={lineup} />
      </section>
      <Epigraph cite="U.S. Constitution · Article I, Section 5" text="Each House shall keep a Journal of its Proceedings, and from time to time publish the same…"
        gloss="The record is public by design. Our shows read it aloud." />
    </div>
  );
}
