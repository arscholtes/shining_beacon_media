import { Epigraph } from "../../components/Epigraph.tsx";
import { Sources } from "../../components/Sources.tsx";
import { benchSeats } from "../../lib/courts.ts";
import { bench } from "../../lib/db/courts.ts";
import { initials } from "../../lib/member.ts";
import styles from "./courts.module.css";
import { easternToday } from "../../lib/dates.ts";

const YEAR = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric" });

/** The Courts, built to the Courts design board: the Supreme Court's bench with the justices sitting today, and the
 * docket and lower-court challenges saying they are not loaded yet. */
export default async function CourtsPage() {
  const today = easternToday();
  const justices = await bench(today);
  const order = benchSeats(justices.length);

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Article III · The judicial branch</span>
        <h1>Where laws go to be tested</h1>
        <p className="lead">The nine seats of the Supreme Court and the courts of appeals below it. Cases, rulings and how each justice voted are not loaded yet.</p>
        <nav aria-label="Courts sections" className={styles.subnav}><a href="#bench-h">The justices</a><a href="/courts/federal">Federal courts &amp; nominations</a></nav>
      </header>

      <section aria-labelledby="bench-h" id="justices" className="member-section">
        <div className="section-head"><h2 id="bench-h">The bench</h2></div>
        <div className={styles.benchWrap}>
          <div className={styles.bench}>
            {order.map((rank, i) => {
              const j = justices[rank]!;
              const angle = Math.PI * (1 - i / Math.max(1, order.length - 1));
              return (
                <a key={j.personId} href={`/courts/justices/${j.personId}`} className={`${styles.seat} ${rank === 0 ? styles.chief : ""}`}
                  style={{ left: `${50 + 44 * Math.cos(angle)}%`, top: `${82 - 66 * Math.sin(angle)}%` }} aria-label={`${j.office} ${j.name}`}>{initials(j.name)}</a>
              );
            })}
            <div className={styles.benchFoot}><span className="eyebrow">The Supreme Court</span><span className="small">{justices.length} justices sitting today</span></div>
          </div>
        </div>
        <div className={styles.justices}>
          {justices.map((j) => (
            <a key={j.personId} href={`/courts/justices/${j.personId}`} className={styles.justice}>
              <span className="eyebrow">{j.office}</span><strong>{j.name}</strong>
              <span className="small">{[j.since && `Since ${YEAR.format(new Date(j.since))}`, j.appointedBy && `appointed by ${j.appointedBy}`].filter(Boolean).join(" · ")}</span>
            </a>
          ))}
        </div>
        <p className="small source-line">Seated as the Court sits: the Chief Justice in the middle, the associates alternately outward by seniority. Majority and dissent colours come once cases are loaded.</p>
      </section>

      <section aria-labelledby="term-h" id="cases" className="member-section">
        <div className="section-head"><h2 id="term-h">This term</h2></div>
        <div className={styles.empty}>
          <p>We don’t load the Court’s cases yet. When we do, each will show the question, how each justice ruled, and the law or action at stake.</p>
          <p className="small">The Court publishes its docket, opinions and argument audio at <a href="https://www.supremecourt.gov" rel="noreferrer">supremecourt.gov ↗</a></p>
        </div>
      </section>

      <section aria-labelledby="lc-h" className="member-section">
        <div className="section-head"><h2 id="lc-h">Laws in court right now</h2></div>
        <div className={styles.empty}>
          <p>Federal laws and executive actions facing challenges in the lower courts are not loaded yet.</p>
          <p className="small">CourtListener, from the Free Law Project, keeps federal dockets and opinions: <a href="https://www.courtlistener.com" rel="noreferrer">courtlistener.com ↗</a></p>
        </div>
      </section>

      <section aria-label="So Ordered" className={styles.promo}>
        <div><span className="eyebrow gold">So Ordered</span><p>Our show on the Court: each big case, what was argued, and what the ruling changes.</p></div>
        <a className="button" href="/shows/so-ordered">Watch the series</a>
      </section>

      <Epigraph cite="U.S. Constitution · Article III, Section 1"
        text="The judicial Power of the United States, shall be vested in one supreme Court, and in such inferior Courts as the Congress may from time to time ordain and establish."
        gloss="One court is in the text. Congress built the rest." />
      <Sources ids={["sbm-editorial"]} />
    </div>
  );
}
