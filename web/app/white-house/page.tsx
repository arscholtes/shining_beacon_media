import { BillPath } from "../../components/BillPath.tsx";
import { Epigraph } from "../../components/Epigraph.tsx";
import { Sources } from "../../components/Sources.tsx";
import { congressName } from "../../lib/bill.ts";
import { nextCongress } from "../../lib/db/home.ts";
import { officeHolders, sentToPresident, vetoes } from "../../lib/db/whitehouse.ts";
import { overrideTone } from "../../lib/whitehouse.ts";
import styles from "./whitehouse.module.css";
import { easternToday } from "../../lib/dates.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const dated = (d: string | null) => (d ? DATE.format(new Date(d)) : "—");

/** The White House, built to the Executive design board: who holds the two offices, the bills sent to the President,
 * every veto and override vote in the bills we hold, and the trackers still waiting for their data. */
export default async function WhiteHousePage() {
  const today = easternToday();
  const next = await nextCongress(today);
  if (!next) throw new Error("public_record.congress holds no Congress that begins after today, so the current one is unknown");
  const congress = next.number - 1;
  const [offices, sent, vetoed] = await Promise.all([officeHolders(today), sentToPresident(congress), vetoes(25)]);

  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Article II · The executive branch</span>
        <h1>What the president signs, and what happens next</h1>
        <p className="lead">The bills sent to the President and every veto, read from the bills’ own histories. Executive actions and nominations are not loaded yet.</p>
        <nav aria-label="White House sections" className={styles.subnav}>
          <a href="/white-house/cabinet">Cabinet &amp; agencies</a><a href="/rules">Rules open for comment</a>
          <a href="/white-house/cabinet#nom-h">Nominations</a><a href="#vetoes">Vetoes</a>
        </nav>
      </header>

      <section aria-label="In office" className={styles.offices}>
        {offices.map((o) => (
          <div key={o.office} className={styles.office}>
            <span className="eyebrow">{o.office}</span>
            <strong><a href={`/members/${o.personId}`}>{o.name}</a></strong>
            <span className="small">{[o.party, o.since && `since ${dated(o.since)}`].filter(Boolean).join(" · ")}</span>
          </div>
        ))}
      </section>

      <section aria-labelledby="desk-h" className="member-section">
        <div className="section-head"><h2 id="desk-h">Sent to the President</h2></div>
        <p className="small">The President has ten days, Sundays excepted, to sign or return a bill; if Congress adjourns first, an unsigned bill can die by pocket veto. These are the {congressName(congress)}’s bills our bill-status rule puts at this step, each with the source’s latest action.</p>
        <div className="progress"><BillPath step={4} /></div>
        {sent.length > 0 ? (
          <div className="table-wrap">
            <table className="record">
              <thead><tr><th scope="col">Bill</th><th scope="col">Title</th><th scope="col">Presented</th><th scope="col">Latest action</th></tr></thead>
              <tbody>{sent.map((b) => (
                <tr key={b.id}><td className="mono"><a href={`/bills/${b.id}`}>{b.identifier}</a></td><td>{b.title}</td>
                  <td className="mono">{dated(b.presented)}</td><td className="small">{b.latestAction ?? "—"}</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="small">No bill of the {congressName(congress)} has reached this step.</p>}
        <p className="small source-line">Our rule · five steps, read from the action codes in each bill’s history.</p>
      </section>

      <section aria-labelledby="veto-h" id="vetoes" className="member-section">
        <div className="section-head"><h2 id="veto-h">Vetoes</h2><span className="mono small">LATEST 25 · BILLS FROM 2003 ON</span></div>
        <div className="table-wrap">
          <table className="record">
            <thead><tr><th scope="col">Bill</th><th scope="col">Title</th><th scope="col">Vetoed</th><th scope="col">Override votes</th></tr></thead>
            <tbody>{vetoed.map((v) => (
              <tr key={v.id}>
                <td className="mono"><a href={`/bills/${v.id}`}>{v.identifier}</a><br /><span className="small">{congressName(Number(v.congress))}</span></td>
                <td>{v.title}</td><td className="mono">{dated(v.vetoed)}</td>
                <td>{v.overrides.length > 0 ? (
                  <ul className={styles.overrides}>{v.overrides.map((o, i) => (
                    <li key={i} className={styles[overrideTone(o.code)]}><span className="mono">{dated(o.date)}</span> {o.description}</li>
                  ))}</ul>
                ) : <span className="small">None in the record</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="small source-line">Each veto and override vote as the Library of Congress records it in the bill’s history. The roll calls are on each bill’s page.</p>
      </section>

      <section aria-labelledby="eo-h" id="actions" className="member-section">
        <div className="section-head"><h2 id="eo-h">Executive action tracker</h2></div>
        <div className={styles.empty}>
          <p>We don’t load executive orders, memoranda or proclamations yet. When we do, each will show what it does, whether it still stands, and where it meets the courts.</p>
          <p className="small">Until then, the Office of the Federal Register publishes every one: <a href="https://www.federalregister.gov/presidential-documents" rel="noreferrer">federalregister.gov ↗</a></p>
        </div>
      </section>

      <section aria-labelledby="nom-h" className="member-section">
        <div className="section-head"><h2 id="nom-h">Nominations pipeline</h2></div>
        <div className={styles.empty}>
          <p>We don’t load nominations yet. When we do, each will show where it stands on the way to Senate confirmation.</p>
          <p className="small">Congress.gov lists every nomination: <a href="https://www.congress.gov/nominations" rel="noreferrer">congress.gov ↗</a></p>
        </div>
      </section>

      <section aria-label="Yea or Nay, White House" className={styles.promo}>
        <div><span className="eyebrow blue">Yea or Nay · White House</span>
          <p>Each big executive action, broken down like a bill: what it does, who it affects, and whether it holds up.</p></div>
        <a className="button" href="/shows/yea-or-nay">Watch the series</a>
      </section>

      <Epigraph cite="U.S. Constitution · Article II, Section 1" text="The executive Power shall be vested in a President of the United States of America."
        gloss="One sentence, one office. Everything on this page flows from it." />
      <Sources ids={["congress-legislators", "govinfo-billstatus"]} />
    </div>
  );
}
