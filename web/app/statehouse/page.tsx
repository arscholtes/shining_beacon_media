import { notFound } from "next/navigation";
import { Epigraph } from "../../components/Epigraph.tsx";
import { SeatMap, type LegendItem } from "../../components/SeatMap.tsx";
import { Sources } from "../../components/Sources.tsx";
import { seatedMembers } from "../../lib/db/floor.ts";
import { chamberShape } from "../../lib/floor.ts";
import { locationOf } from "../../lib/db/reader.ts";
import { chambers, legislatureStates, mayors, statewideOfficers } from "../../lib/db/statehouse.ts";
import { divisionFor, partySeats } from "../../lib/statehouse.ts";
import { viewer } from "../../lib/viewer.ts";
import styles from "./statehouse.module.css";
import { easternToday } from "../../lib/dates.ts";

const LEGEND = [["dem", "Democrat"], ["other", "Independent, nonpartisan or other"], ["rep", "Republican"]] as const;
const SHORT: Record<string, string> = { dem: "D", other: "other", rep: "R" };
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
// The state shown when the address names none and the reader's own is not on file.
const FIRST_STATE = "in";

type Search = { state?: string; chamber?: string };

/** The Statehouse, built to the Statehouse design board: a state's chambers as seat maps, its statewide officers, and
 * the mayors with a current term. State bills and city and county votes are not loaded yet. */
export default async function StatehousePage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const today = easternToday();
  const [states, reader] = await Promise.all([legislatureStates(today), viewer()]);
  const home = reader ? await locationOf(reader.userId) : [];
  const readerState = states.find((s) => home.some((d) => d === s.division || d.startsWith(`${s.division}/`)));
  const division = divisionFor(params.state ?? readerState?.code ?? FIRST_STATE, states);
  if (!division) notFound();
  const state = states.find((s) => s.division === division)!;
  const [bodies, officers, cityHall] = await Promise.all([chambers(division), statewideOfficers(division, today), mayors(division, today)]);
  const chamber = bodies.find((c) => c.id === (params.chamber ?? bodies[0]?.id));
  if (!chamber) notFound();
  const seats = partySeats(await seatedMembers(chamber.id, today));
  const legend: LegendItem[] = LEGEND.map(([key, label]) => ({ key, label, count: seats.filter((s) => s.key === key).length }));
  const href = (chamberId: string) => `/statehouse?state=${state.code}&chamber=${encodeURIComponent(chamberId)}`;

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Statehouse &amp; local</span>
        <h1>The laws closest to home.</h1>
        <p className="lead">State legislatures pass far more bills than Congress, and city councils set your property taxes. Who sits in each chamber today is here; state bills and local votes are not loaded yet.</p>
        <form action="/statehouse" className={styles.picker}>
          <label htmlFor="state-pick" className="eyebrow">Choose a state
            <select id="state-pick" name="state" defaultValue={state.code}>
              {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
            </select>
          </label>
          <button type="submit">Show</button>
        </form>
      </header>

      <section aria-labelledby="leg-h" className="member-section">
        <div className="section-head"><h2 id="leg-h">{state.name}’s legislature</h2></div>
        {bodies.length > 1 && (
          <nav aria-label="Choose a chamber" className={styles.tabs}>
            {bodies.map((c) => <a key={c.id} href={href(c.id)} aria-current={c.id === chamber.id ? "page" : undefined}>{c.name}</a>)}
          </nav>
        )}
        {seats.length > 0 ? (
          <SeatMap title={chamber.name} seats={seats} size={(chamberShape(seats.length).seat / 960) * 100}
            legendTitle="Party" legend={legend} view="map" detail="party"
            idle={{ kicker: chamber.name.toUpperCase(), big: legend.map((l) => `${l.count} ${SHORT[l.key]}`).join(" · "), small: `${seats.length} members hold a seat today` }} />
        ) : <p className="small">We hold no one seated in the {chamber.name} today.</p>}
        <p className="small source-line">Who holds each seat comes from Open States; party is the party of their current term.</p>
      </section>

      <section aria-labelledby="off-h" className="member-section">
        <div className="section-head"><h2 id="off-h">Statewide officers</h2></div>
        {officers.length > 0 ? (
          <div className={styles.officers}>
            {officers.map((o) => (
              <a key={`${o.personId}-${o.office}`} href={`/members/${o.personId}`} className={styles.officer}>
                <span className="eyebrow">{o.office}</span><strong>{o.name}</strong>
                <span className="small">{[o.party, o.since && `since ${DATE.format(new Date(o.since))}`].filter(Boolean).join(" · ")}</span>
              </a>
            ))}
          </div>
        ) : <p className="small">We hold no statewide officers for {state.name}.</p>}
      </section>

      <section aria-labelledby="bills-h" className="member-section">
        <div className="section-head"><h2 id="bills-h">Bills to watch</h2></div>
        <div className={styles.two}>
          <div className={styles.empty}>
            <p>We don’t load state bills or votes yet. When we do, {state.name}’s bills will be tracked the way Congress’s are, step by step.</p>
            <p className="small">Open States follows every state legislature: <a href="https://openstates.org" rel="noreferrer">openstates.org ↗</a></p>
          </div>
          <aside className={styles.aside}>
            <span className="eyebrow blue">Your state legislators</span>
            <p className="small">Enter your address once to find who represents you, from the statehouse to Congress.</p>
            <a className="button" href="/my-reps">Find them</a>
          </aside>
        </div>
      </section>

      <section aria-labelledby="local-h" className="member-section">
        <div className="section-head"><h2 id="local-h">City &amp; county</h2></div>
        {cityHall.length > 0 ? (
          <div className={styles.officers}>
            {cityHall.map((m) => (
              <a key={`${m.personId}-${m.place}`} href={`/members/${m.personId}`} className={styles.officer}>
                <span className="eyebrow">Mayor of {m.place}</span><strong>{m.name}</strong>
                {m.until && <span className="small">term ends {DATE.format(new Date(m.until))}</span>}
              </a>
            ))}
          </div>
        ) : <p className="small">We hold no mayor with a current term in {state.name}.</p>}
        <div className={styles.empty}>
          <p>These are the mayors Open States lists with a term that hasn’t ended; many cities are missing. City councils, county commissions and their votes are not loaded yet.</p>
        </div>
      </section>

      <section aria-label="The Several States" className={styles.promo}>
        <div><span className="eyebrow blue">The Several States</span><p>Our show on the statehouses: what fifty legislatures are doing while Congress talks.</p></div>
        <a className="button" href="/shows/the-several-states">Watch the series</a>
      </section>

      <Epigraph cite="U.S. Constitution · Amendment X"
        text="The powers not delegated to the United States by the Constitution, nor prohibited by it to the States, are reserved to the States respectively, or to the people."
        gloss="Most of the law you live under starts here." />
      <Sources ids={["openstates"]} />
    </div>
  );
}
