import { SampleTag } from "../../components/SampleTag.tsx";
import { corrections } from "../../lib/db/about.ts";
import { CONTACT, FUNDING, MISSION, STANDARDS } from "../../lib/sample/about.ts";
import styles from "./about.module.css";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** About, built to the About design board. The mission, standards, funding and contact speak for the publication and
 * stay the design's draft, tagged SAMPLE, until the publisher writes them; the corrections log is the record's own. */
export default async function AboutPage() {
  const log = await corrections(50);
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">About us · {MISSION.motto}</span>
        <h1 id="mi-h">{MISSION.title}</h1>
        <p className="lead">{MISSION.text} <SampleTag /></p>
        <p className="small">{MISSION.founder}</p>
      </header>

      <section aria-labelledby="sd-h" className="member-section">
        <div className="section-head"><h2 id="sd-h">Our standards</h2><SampleTag /></div>
        <p className="small">A draft, until the publisher adopts it.</p>
        <ul className={styles.list}>{STANDARDS.map((s) => <li key={s}>{s}</li>)}</ul>
      </section>

      <section aria-labelledby="co-h" className="member-section">
        <div className="section-head"><h2 id="co-h">Corrections log</h2></div>
        <p className="small">Every correction, in one public place.</p>
        {log.length > 0 ? (
          <ul className={styles.list}>{log.map((c) => <li key={c.id}><span className="mono">{DATE.format(new Date(c.published))}</span> · It said “{c.was}”; it is “{c.nowIs}”.</li>)}</ul>
        ) : <div className={styles.empty}><p>No corrections have been published.</p></div>}
      </section>

      <section aria-labelledby="fu-h" className="member-section">
        <div className="section-head"><h2 id="fu-h">Funding &amp; ownership</h2><SampleTag /></div>
        <p>{FUNDING}</p>
      </section>

      <section aria-labelledby="ct-h" className="member-section">
        <div className="section-head"><h2 id="ct-h">Contact &amp; tips</h2><SampleTag /></div>
        <p>{CONTACT}</p>
        <p className="small"><a href="/sources">How we gather the record</a></p>
      </section>
    </div>
  );
}
