import { recordLabel } from "../../lib/about.ts";
import { sourceSummaries } from "../../lib/db/about.ts";
import styles from "../about/about.module.css";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** Sources and methods, built to the Sources design board: every source we load, its license, what it gave us, and
 * when we last fetched it. */
export default async function SourcesPage() {
  const sources = await sourceSummaries();
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Sources and methods</span>
        <h1>Where every fact comes from</h1>
        <p className="lead">Each source below, what it gave us, and when we last asked it. The chambers’, GovInfo’s and Voteview’s files come through one downloader, which keeps a copy of each file and logs every request; the open datasets of legislators are pulled from their published repositories each morning.</p>
      </header>
      <section aria-label="Sources" className={styles.sources}>
        {sources.map((s) => (
          <article key={s.id} id={s.id} className={styles.source}>
            <strong>{s.url ? <a href={s.url} rel="noreferrer">{s.name}</a> : s.name}</strong>
            <div className={styles.meta}>
              <span>{s.license ? `License: ${s.license}` : "No license stated"}</span>
              <span>{s.lastFetched ? `Last fetched ${DATE.format(new Date(s.lastFetched))}` : "Not fetched by our downloader"}</span>
              {s.requests > 0 && <span>{s.requests.toLocaleString("en-US")} requests logged</span>}
            </div>
            {s.records.length > 0 ? (
              <ul className={styles.gave} aria-label={`What ${s.name} gave us`}>
                {s.records.map((r) => <li key={r.table}>{r.count.toLocaleString("en-US")} {recordLabel(r.table, r.count)}</li>)}
              </ul>
            ) : <span className="small">No records in the store name this source yet.</span>}
          </article>
        ))}
      </section>
    </div>
  );
}
