import { notFound } from "next/navigation";
import { Epigraph } from "../../../../components/Epigraph.tsx";
import { PortraitCredit, PortraitImage } from "../../../../components/Portrait.tsx";
import { Sources } from "../../../../components/Sources.tsx";
import { bench, justice } from "../../../../lib/db/courts.ts";
import { initials } from "../../../../lib/member.ts";
import styles from "../../courts.module.css";
import { easternToday } from "../../../../lib/dates.ts";

// The same for every reader: rendered once every ten minutes and served from the server's memory in between.
export const dynamic = "force-static";
export const revalidate = 600;

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

/** A justice's page, built to the Justice design board: their seat on the Court and their colleagues. Opinions and
 * agreement figures come once cases are loaded. */
export default async function JusticePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const j = await justice(id);
  if (!j) notFound();
  const colleagues = (await bench(easternToday())).filter((c) => c.personId !== j.personId);
  const title = j.office === "Chief Justice" ? "Chief Justice" : "Justice";

  return (
    <div className={`wide ${styles.page}`}>
      <section aria-labelledby="j-name" className={styles.hero}>
        {j.portrait
          ? <div className={styles.initials}><PortraitImage portrait={j.portrait} name={j.name} /></div>
          : <div className={styles.initials} aria-hidden="true">{initials(j.name)}</div>}
        <div className={styles.who}>
          <nav aria-label="Breadcrumb" className="small crumbs"><a href="/courts">Courts</a> / Supreme Court / Justices</nav>
          <h1 id="j-name">{title} {j.name}</h1>
          <p className="service">
            {[j.office, j.appointedBy && `Appointed by ${j.appointedBy}`, j.since && `Serving since ${DATE.format(new Date(j.since))}`,
              j.until && `Served until ${DATE.format(new Date(j.until))}`].filter(Boolean).join(" · ")}
          </p>
          {j.portrait && <PortraitCredit portrait={j.portrait} />}
        </div>
      </section>

      <section aria-labelledby="term-h" className="member-section">
        <div className="section-head"><h2 id="term-h">This term</h2></div>
        <div className={styles.empty}>
          <p>How often {j.name} is in the majority, the opinions they wrote, and who they agree with come once the Court’s cases are loaded. We count those ourselves from the opinions, and will say so.</p>
        </div>
      </section>

      {colleagues.length > 0 && (
        <section aria-labelledby="col-h" className="member-section">
          <div className="section-head"><h2 id="col-h">On the bench with them</h2></div>
          <div className={styles.justices}>
            {colleagues.map((c) => (
              <a key={c.personId} href={`/courts/justices/${c.personId}`} className={styles.justice}><span className="eyebrow">{c.office}</span><strong>{c.name}</strong></a>
            ))}
          </div>
        </section>
      )}

      <Epigraph cite="U.S. Constitution · Article III, Section 1" text="The Judges, both of the supreme and inferior Courts, shall hold their Offices during good Behaviour…"
        gloss="Tenure without a term, so a ruling never costs a judge the job." />
      <Sources ids={["sbm-editorial"]} />
    </div>
  );
}
