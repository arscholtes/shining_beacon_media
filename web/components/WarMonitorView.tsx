// The War Monitor as the canvas's WarMonitor board lays it out: where the United States used force in 2025 by the White
// House's own report, the War Powers Resolution's deadlines, Congress's record on the war power, the roll calls on the
// war-powers resolutions, and every source. The parts the board marks as simulated are left out.
import type { VoteEntry } from "../lib/db/home.ts";
import { AUTHORITIES, byAuthority, CLOCK, MILESTONES, PLACES, REMOVAL, REPORT, SOURCES, WAR_POWERS_TOPIC } from "../lib/war-monitor.ts";
import { WarGlobe } from "./WarGlobe.tsx";
import styles from "./WarMonitorView.module.css";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/**
 * @param votes [VoteEntry[] | null] the roll calls on the war-powers topic's bills, newest first; null until the topic is opened
 * @return [JSX.Element] the whole War Monitor
 */
export function WarMonitorView({ votes }: { votes: VoteEntry[] | null }) {
  return (
    <div className={`wide ${styles.monitor}`}>
      <header className={styles.bar}>
        <div className={styles.wordmark}>
          <span className={styles.name}>War Monitor</span>
          <span className={styles.byline}>A station of Among Nations · Shining Beacon Media</span>
        </div>
        <span className={styles.tag}>Record: the 2025 report</span>
        <a className={styles.exit} href="/world">← Exit to the World desk</a>
      </header>

      <div className={styles.intro}>
        <div className={styles.introText}>
          <span className={styles.kicker}>Use of force · calendar year 2025 · as reported to Congress</span>
          <h1>Where the United States used force</h1>
          <p className={styles.dek}>Eight places, taken from the White House’s own yearly report to Congress. For each, the legal authority the report cites. Nothing here is our estimate.</p>
        </div>
        <dl className={styles.counts}>
          <div><dt>Places</dt><dd className={styles.hot}>{PLACES.length}</dd></div>
          {byAuthority().map(([a, n]) => <div key={a}><dt>{AUTHORITIES[a].label}</dt><dd data-authority={a}>{n}</dd></div>)}
        </dl>
      </div>
      <p className={styles.opening}>
        The report’s opening sentence puts all eight under the President’s Article II authority: “{REPORT.opening}” Its section on each
        place adds the 2001 AUMF for three of them, and the count above follows those sections.{" "}
        <a href={REPORT.url} rel="noreferrer">Read the report (White House, PDF)</a>
      </p>

      <WarGlobe />

      <section aria-labelledby="wm-clock" className={styles.section}>
        <div className={styles.head}><h2 id="wm-clock">The War Powers clock</h2><span>50 U.S.C. 1543–1544</span></div>
        <p className={styles.note}>The law’s three deadlines, as it states them.</p>
        <ol className={styles.clock}>
          {CLOCK.map((c) => (
            <li key={c.span}>
              <span className={styles.span}>{c.span}</span>
              <span>{c.what}</span>
              <a className={styles.cite} href={c.source.url} rel="noreferrer">{c.cite}</a>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="wm-congress" className={styles.section}>
        <div className={styles.head}><h2 id="wm-congress">Congress and the war power</h2><span>Art. I, § 8</span></div>
        <div className={styles.milestones}>
          {MILESTONES.map((m) => (
            <article key={m.title} className={styles.milestone}>
              <span className={styles.kicker}>{m.kicker}</span>
              <span className={styles.figure}>{m.figure}</span>
              <h3>{m.title}</h3>
              <p>{m.line}</p>
              {m.votes && (
                <p className={styles.links}>
                  The final votes: {m.votes.map((v, i) => <span key={v.id}>{i > 0 && " · "}<a href={`/votes/${v.id}`}>{v.label}</a></span>)}
                </p>
              )}
              <p className={styles.links}>
                {m.sources.map((s, i) => <span key={s.url + s.title}>{i > 0 && " · "}<a href={s.url} rel="noreferrer">{s.publisher}</a></span>)}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="wm-votes" className={styles.section}>
        <div className={styles.head}><h2 id="wm-votes">What Congress has done about it</h2><span>Votes · from the roll calls</span></div>
        <p className={styles.note}>
          The 1973 law says forces in hostilities without a declaration or an authorization “{REMOVAL.quote}” (
          <a href={REMOVAL.source.url} rel="noreferrer">{REMOVAL.cite}</a>).
          {votes !== null && <> These are the roll calls on the bills in the <a href={`/topics/${WAR_POWERS_TOPIC}`}>war-powers topic</a>, newest first, with each result in its source’s words.</>}
        </p>
        {votes === null || votes.length === 0 ? (
          <p className={styles.empty}>{votes === null ? "No bills are followed here yet." : "The record holds no roll call on these bills yet."}</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.votes}>
              <thead><tr><th scope="col">Date</th><th scope="col">Bill</th><th scope="col">The question</th><th scope="col">Result</th><th scope="col">Yea–nay</th></tr></thead>
              <tbody>
                {votes.map((v) => (
                  <tr key={v.id}>
                    <td className={styles.mono}>{v.date ? DATE.format(new Date(v.date)) : ""}</td>
                    <td>{v.bill && <a href={`/bills/${v.bill.id}`}><span className={styles.mono}>{v.bill.identifier}</span></a>}<span className={styles.chamber}>{v.chamber}</span></td>
                    <td><a href={`/votes/${v.id}`}>{v.question}</a></td>
                    <td>{v.result}</td>
                    <td className={styles.mono}>{v.yea !== null && v.nay !== null ? <><span className={styles.yea}>{v.yea}</span>–<span className={styles.nay}>{v.nay}</span></> : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="wm-sources" className={styles.section}>
        <div className={styles.head}><h2 id="wm-sources">Where this comes from</h2><span>Read {REPORT.read}</span></div>
        <ul className={styles.sources}>
          {SOURCES.map((s) => (
            <li key={s.url + s.title}>
              <span className={styles.kicker}>{s.publisher}</span>
              <a href={s.url} rel="noreferrer">{s.title}</a>
            </li>
          ))}
          <li><span className={styles.kicker}>The roll calls</span><span>The House Clerk’s and the Senate’s, as the record holds them; each vote’s page links its source.</span></li>
        </ul>
      </section>

      <p className={styles.motto}>The station shows what the government has put on the record. It does not predict, and it does not track troops.</p>
    </div>
  );
}
