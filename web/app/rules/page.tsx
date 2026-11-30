import { Epigraph } from "../../components/Epigraph.tsx";
import styles from "../white-house/whitehouse.module.css";

/** Agency rules, built to the Rules design board. Rules and their comment periods are not loaded yet, so the page says
 * what it will hold and where the record is kept today. */
export default function RulesPage() {
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <nav aria-label="Breadcrumb" className="small crumbs"><a href="/white-house">White House</a> / Agency rules</nav>
        <h1>The rules being written right now, and your window to weigh in</h1>
        <p className="lead">Agencies turn laws into detailed rules. Before most become final, anyone can submit a public comment, and the agency has to consider it.</p>
      </header>
      <section aria-labelledby="open-h" className="member-section">
        <div className="section-head"><h2 id="open-h">Open for comment</h2></div>
        <div className={styles.empty}>
          <p>We don’t load agency rules or their comment periods yet. When we do, each rule will show its agency, its stage, and the days left to comment.</p>
          <p className="small">Until then, every open comment period is on <a href="https://www.regulations.gov" rel="noreferrer">regulations.gov ↗</a>, and every proposed and final rule is in the <a href="https://www.federalregister.gov" rel="noreferrer">Federal Register ↗</a>.</p>
        </div>
      </section>
      <Epigraph cite="U.S. Constitution · Amendment I" text="…the right of the people peaceably to assemble, and to petition the Government for a redress of grievances."
        gloss="A public comment on a proposed rule is a petition. Agencies have to read it." />
    </div>
  );
}
