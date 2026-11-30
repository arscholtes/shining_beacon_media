import { notFound } from "next/navigation";
import { Epigraph } from "../../../components/Epigraph.tsx";
import { Sources } from "../../../components/Sources.tsx";
import { stateOf } from "../../../lib/courts.ts";
import { circuits } from "../../../lib/db/courts.ts";
import { locationOf } from "../../../lib/db/reader.ts";
import { viewer } from "../../../lib/viewer.ts";
import styles from "../courts.module.css";

const short = (name: string) => name.replace(/^U\.S\. Court of Appeals for the /, "");

/** The federal courts, built to the Judiciary design board: the courts of appeals and what each covers, the signed-in
 * reader's own circuit marked. Judgeships, vacancies and judicial nominations are not loaded yet. */
export default async function FederalCourtsPage({ searchParams }: { searchParams: Promise<{ circuit?: string }> }) {
  const { circuit } = await searchParams;
  const [all, reader] = await Promise.all([circuits(), viewer()]);
  const state = reader ? stateOf(await locationOf(reader.userId)) : null;
  const yours = state ? all.find((c) => c.states.some((s) => s.id === state)) : undefined;
  const chosen = all.find((c) => c.id === (circuit ?? yours?.id ?? all[0]?.id));
  if (!chosen) notFound();

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <nav aria-label="Breadcrumb" className="small crumbs"><a href="/courts">Courts</a> / Federal courts</nav>
        <h1>Below the Supreme Court</h1>
        <p className="lead">{all.length} courts of appeals decide nearly every federal appeal. Their judges serve for life, so every confirmation lasts decades.</p>
      </header>

      <section aria-labelledby="circ-h" className="member-section">
        <div className="section-head"><h2 id="circ-h">The {all.length} circuits</h2></div>
        <div className={styles.circuits}>
          <div className={styles.grid}>
            {all.map((c) => (
              <a key={c.id} href={`/courts/federal?circuit=${c.id}`} className={styles.circuit} aria-current={c.id === chosen.id ? "true" : undefined}>
                <strong>{short(c.name)}</strong>
                <span>{c.states.length > 0 ? c.states.map((s) => s.name).join(", ") : "Nationwide, by subject"}</span>
                {c.id === yours?.id && <span className={styles.yours}>YOUR CIRCUIT</span>}
              </a>
            ))}
          </div>
          <aside className={styles.aside} aria-labelledby="sel-h">
            <span className="eyebrow blue">Court of appeals</span>
            <strong id="sel-h">{short(chosen.name)}</strong>
            <span className="small">{chosen.states.length > 0 ? chosen.states.map((s) => s.name).join(", ") : "Hears appeals nationwide in cases set by subject, such as patents."}</span>
            <dl>
              <div><dt>Judgeships</dt><dd>Not loaded</dd></div><div><dt>Vacancies</dt><dd>Not loaded</dd></div>
              <div><dt>Pending nominees</dt><dd>Not loaded</dd></div><div><dt>Cases we follow</dt><dd>Not loaded</dd></div>
            </dl>
          </aside>
        </div>
        {!reader && <p className="small"><a href="/sign-in">Sign in</a> and add your address to see your own circuit marked.</p>}
      </section>

      <section aria-labelledby="jn-h" className="member-section">
        <div className="section-head"><h2 id="jn-h">Judicial nominations</h2></div>
        <div className={styles.empty}>
          <p>We don’t load judicial nominations yet. When we do, each nominee will show where they stand in the Senate.</p>
          <p className="small">Congress.gov lists every nomination: <a href="https://www.congress.gov/nominations" rel="noreferrer">congress.gov ↗</a></p>
        </div>
      </section>

      <Epigraph cite="U.S. Constitution · Article II, Section 2"
        text="…he shall nominate, and by and with the Advice and Consent of the Senate, shall appoint… Judges of the supreme Court, and all other Officers of the United States…"
        gloss="Every judge on these courts was nominated by a President and confirmed by the Senate." />
      <Sources ids={["sbm-editorial"]} />
    </div>
  );
}
