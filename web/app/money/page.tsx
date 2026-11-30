import { Sources } from "../../components/Sources.tsx";
import { congressName } from "../../lib/bill.ts";
import { nextCongress } from "../../lib/db/home.ts";
import { membersElect, senateSeatsEnding } from "../../lib/db/money.ts";
import { nextFederalElection } from "../../lib/money.ts";
import styles from "./money.module.css";
import { easternToday } from "../../lib/dates.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

/** Money and elections, built to the Money design board: the next federal election, the members-elect of the next
 * Congress, and the campaign-money sections saying they are not loaded yet. */
export default async function MoneyPage() {
  const today = easternToday();
  const election = nextFederalElection(today);
  const next = await nextCongress(today);
  const seatsTermEnd = `${Number(election.slice(0, 4)) + 1}-01-03`;
  const [elect, senateUp] = await Promise.all([next ? membersElect(next.startDate) : Promise.resolve([]), senateSeatsEnding(seatsTermEnd, today)]);
  const chambers = [...new Set(elect.map((m) => m.chamber))];

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Money and elections</span>
        <h1>Who funds them, and when you get a say</h1>
        <p className="lead">Every election where you can change the seat map. Campaign money from public filings is not loaded yet.</p>
      </header>

      <section aria-label="Next" className={styles.next}>
        <div className={styles.card}>
          <span className="eyebrow">Next federal election</span><strong>{DATE.format(new Date(election))}</strong>
          <span>Every House seat, and the {senateUp} Senate seats whose terms end {DATE.format(new Date(seatsTermEnd))}.</span>
        </div>
        {next && (
          <div className={styles.card}>
            <span className="eyebrow">Next Congress</span><strong>The {congressName(next.number)}</strong>
            <span>Convenes {DATE.format(new Date(next.startDate))} · {elect.length} members-elect in our record, {elect.filter((m) => m.newcomer).length} new to Congress.</span>
          </div>
        )}
      </section>

      {chambers.map((chamber) => {
        const here = elect.filter((m) => m.chamber === chamber && m.newcomer);
        return here.length > 0 && (
          <section key={chamber} aria-label={`New to the ${chamber}`} className="member-section">
            <div className="section-head"><h2>New to the {chamber}</h2><span className="mono small">{here.length} MEMBERS-ELECT</span></div>
            <div className={styles.members}>
              {here.map((m) => <a key={m.personId} href={`/members/${m.personId}`}>{m.name} <span>{[m.party, m.place].filter(Boolean).join(", ")}</span></a>)}
            </div>
          </section>
        );
      })}

      <section aria-labelledby="money-h" className="member-section">
        <div className="section-head"><h2 id="money-h">Campaign money</h2></div>
        <div className={styles.empty}>
          <p>Fundraising by member, the money behind each side of a vote, and outside spending are not loaded yet. They come from the Federal Election Commission’s public filings.</p>
          <p className="small">Until then, the FEC publishes every filing at <a href="https://www.fec.gov/data/" rel="noreferrer">fec.gov ↗</a></p>
        </div>
      </section>

      <section aria-labelledby="cal-h" className="member-section">
        <div className="section-head"><h2 id="cal-h">Election calendar</h2></div>
        <div className={styles.empty}><p>Federal general elections fall on the Tuesday after the first Monday in November of even years. State primaries and local elections are not loaded yet.</p></div>
      </section>
      <Sources ids={["congress-watch", "congress-legislators"]} />
    </div>
  );
}
