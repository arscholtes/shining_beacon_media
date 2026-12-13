import { Epigraph } from "../../components/Epigraph.tsx";
import { Sources } from "../../components/Sources.tsx";
import { ordinal } from "../../lib/bill.ts";
import { congresses, onThisDay } from "../../lib/db/wiki.ts";
import { congressSlug } from "../../lib/wiki.ts";
import styles from "./wiki.module.css";
import { easternToday } from "../../lib/dates.ts";

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric" });
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const year = (date: string) => date.slice(0, 4);

/** The Congressional Wiki, built to the Wiki design board: every Congress from the First, each with what the record holds,
 * and the roll calls taken on today's date in years past. Written entries appear once an editor has reviewed them. */
export default async function WikiPage() {
  const today = easternToday();
  const [all, past] = await Promise.all([congresses(today), onThisDay(today.slice(5), { limit: 8 })]);
  const rollCalls = all.reduce((n, c) => n + c.rollCalls, 0);

  return (
    <div className={`wide ${styles.page}`}>
      <section aria-labelledby="w-h" className={styles.masthead}>
        <span className={styles.motto}>E PLURIBUS UNUM</span>
        <h1 id="w-h">Congressional Wiki</h1>
        <p>Every Congress, from the First in 1789 to the one sitting today: who served and every roll call we hold, {rollCalls.toLocaleString("en-US")} of them.</p>
      </section>

      <section aria-labelledby="cg-h" className="member-section">
        <div className="section-head"><h2 id="cg-h">Browse by Congress</h2></div>
        <p className="small">Each Congress lasts two years. Pick one to see who served and every roll call it took.</p>
        <nav aria-label="Congresses" className={styles.grid}>
          {all.map((c) => (
            <a key={c.number} href={`/wiki/${congressSlug(c.number)}`} aria-label={`${ordinal(c.number)} Congress, ${year(c.startDate)} to ${year(c.endDate)}`}>
              <strong>{c.number}</strong><span>{year(c.startDate)}</span>
            </a>
          ))}
        </nav>
      </section>

      <section aria-labelledby="otd-h" className="member-section">
        <div className="section-head"><h2 id="otd-h">On this day in Congress</h2><span className="mono small">{DAY.format(new Date(today)).toUpperCase()}</span></div>
        {past.length > 0 ? (
          <ol className={styles.days}>
            {past.map((v) => (
              <li key={v.id}><span className="mono">{v.date && DATE.format(new Date(v.date))}</span>
                <span><a href={`/votes/${v.id}`}>{v.question ?? "Roll call"}</a> · {v.chamber}, <a href={`/wiki/${congressSlug(v.congress)}`}>{ordinal(v.congress)} Congress</a>{v.result && ` · ${v.result}`}</span></li>
            ))}
          </ol>
        ) : <p className="small">No roll call in the record was taken on this date.</p>}
      </section>

      <section aria-labelledby="how-h" className="member-section">
        <div className="section-head"><h2 id="how-h">How this wiki works</h2></div>
        <p>Each Congress’s page is built straight from the record: the members from the congress-legislators project and Voteview, the roll calls from the House and Senate clerks and Voteview. Written entries come from our editors, from primary sources, and none appears until an editor has reviewed it. None is published yet.</p>
      </section>

      <Epigraph cite="U.S. Constitution · Article I, Section 5" text="Each House shall keep a Journal of its Proceedings, and from time to time publish the same…"
        gloss="The Congressional Wiki is that Journal, made readable." />
      <Sources ids={["congress-legislators", "voteview", "house-clerk-votes", "senate-votes"]} />
    </div>
  );
}
