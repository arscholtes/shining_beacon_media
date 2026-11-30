import { notFound } from "next/navigation";
import { Epigraph } from "../../../components/Epigraph.tsx";
import { departments } from "../../../lib/db/whitehouse.ts";
import { cabinetSeats, DEPARTMENTS } from "../../../lib/whitehouse.ts";
import styles from "../whitehouse.module.css";

/** The Cabinet, built to the Cabinet design board: a seat per executive department around the table, and the chosen
 * department beside it. Who leads each department is not loaded yet, so every seat says so. */
export default async function CabinetPage({ searchParams }: { searchParams: Promise<{ dept?: string }> }) {
  const { dept } = await searchParams;
  const held = await departments();
  const chosen = held.find((d) => d.id === (dept ?? held[0]?.id));
  if (!chosen) notFound();
  const seats = cabinetSeats(held.length);
  const short = (id: string) => DEPARTMENTS.find((d) => d.id === id)!.short;

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <nav aria-label="Breadcrumb" className="small crumbs"><a href="/white-house">White House</a> / Cabinet &amp; agencies</nav>
        <h1>The Cabinet table</h1>
        <p className="lead">Fifteen executive departments run most of the federal government. Choose a seat for the department. Who leads each one is not loaded yet.</p>
      </header>

      <section aria-label="Cabinet" className={styles.cabinet}>
        <div className={styles.tableWrap}>
          <div className={styles.table}>
            <div className={styles.tableTop}><span className="eyebrow">Cabinet</span><strong>{held.length} departments</strong></div>
            {held.map((d, i) => (
              <a key={d.id} href={`/white-house/cabinet?dept=${d.id}`} className={styles.seat} aria-label={`${d.name}: leader not in our record yet`}
                aria-current={d.id === chosen.id ? "true" : undefined} style={{ left: `${seats[i]!.left}%`, top: `${seats[i]!.top}%` }}>{short(d.id)}</a>
            ))}
          </div>
          <div className={styles.legend}><span aria-hidden="true" /><span>Leader not in our record yet</span></div>
        </div>
        <aside className={styles.dept} aria-labelledby="dept-h">
          <span className="eyebrow blue">Department of</span>
          <h2 id="dept-h">{chosen.name.replace(/^Department of (the )?/, "")}</h2>
          <div className={styles.leader}><span className="small">Secretary: not in our record yet</span></div>
          <dl>
            <div><dt>Budget</dt><dd>Not loaded</dd></div><div><dt>Employees</dt><dd>Not loaded</dd></div>
            <div><dt>Rules open for comment</dt><dd>Not loaded</dd></div><div><dt>Oversight committees</dt><dd>Not linked yet</dd></div>
          </dl>
          <a className="button" href="/rules">Rules being written →</a>
          <a className="button" href="/floor#committees">Congress’s committees</a>
        </aside>
      </section>

      <section aria-labelledby="nom-h" className="member-section">
        <div className="section-head"><h2 id="nom-h">Pending nominations</h2></div>
        <div className={styles.empty}>
          <p>We don’t load nominations yet. When we do, each will show its step on the way to confirmation: nominated, hearing, committee vote, Senate floor, confirmed.</p>
          <p className="small">Congress.gov lists every nomination: <a href="https://www.congress.gov/nominations" rel="noreferrer">congress.gov ↗</a></p>
        </div>
      </section>

      <Epigraph cite="U.S. Constitution · Article II, Section 2"
        text="…he may require the Opinion, in writing, of the principal Officer in each of the executive Departments, upon any Subject relating to the Duties of their respective Offices…"
        gloss="The only place the Constitution mentions what became the Cabinet." />
    </div>
  );
}
