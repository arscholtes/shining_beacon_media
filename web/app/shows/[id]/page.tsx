import { notFound } from "next/navigation";
import { ShowStatus } from "../../../components/ShowStatus.tsx";
import { episodes } from "../../../lib/db/onair.ts";
import { shows } from "../../../lib/db/record.ts";
import styles from "../onair.module.css";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** A show's page, built from the Watch and Episode design boards: what the show covers and its episodes. */
export default async function ShowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lineup = await shows();
  const show = lineup.find((s) => s.id === id);
  if (!show) notFound();
  const published = await episodes(show.name);

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <nav aria-label="Breadcrumb" className="small crumbs"><a href="/shows">Shows</a> / {show.name}</nav>
        <h1>{show.name}</h1>
        <p className="lead">{show.covers}</p>
        <ShowStatus show={show} />
      </header>
      <section aria-labelledby="ep-h" className="member-section">
        <div className="section-head"><h2 id="ep-h">Episodes</h2></div>
        {published.length > 0 ? (
          <ol className={styles.episodes}>
            {published.map((e) => (
              <li key={e.id}>
                <span className="eyebrow">{[e.segment, e.published && DATE.format(new Date(e.published))].filter(Boolean).join(" · ")}</span>
                {e.url ? <a href={e.url} rel="noreferrer"><strong>{e.title}</strong></a> : <strong>{e.title}</strong>}
                {e.dek && <span className="small">{e.dek}</span>}
              </li>
            ))}
          </ol>
        ) : <div className={styles.empty}><p>No episodes of {show.name} are published yet.</p></div>}
      </section>
      <section aria-labelledby="more-h" className="member-section">
        <div className="section-head"><h2 id="more-h">The rest of the lineup</h2></div>
        <div className={styles.lineup}>
          {lineup.filter((s) => s.id !== show.id).map((s) => (
            <a key={s.id} href={`/shows/${s.id}`} className={styles.show}><strong>{s.name}</strong><span>{s.covers}</span></a>
          ))}
        </div>
      </section>
    </div>
  );
}
