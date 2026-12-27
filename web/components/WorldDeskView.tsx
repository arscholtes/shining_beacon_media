// The World desk as the canvas's World board lays it out: who holds which power abroad, the Senate's treaty votes, the
// kinds of international agreement, the ambassador votes, the War Monitor's places and the resolutions filed to block an
// arms sale. The board's parts the record cannot fill yet (pending treaties and nominations, review clocks, sanctions,
// aid, episodes and alerts) are left out until loaders bring them.
import type { ReactNode } from "react";
import { congressName } from "../lib/bill.ts";
import type { ArmsResolution, SenateVote } from "../lib/db/world.ts";
import { AUTHORITIES, CLOCK, PLACES } from "../lib/war-monitor.ts";
import { AMBASSADORS, ARMS, EPIGRAPH, OPENING, POWERS, POWERS_SOURCE, PROMISES, SOURCES, TWO_THIRDS } from "../lib/world.ts";
import { Epigraph } from "./Epigraph.tsx";
import styles from "./WorldDeskView.module.css";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const day = (date: string | null) => (date ? DATE.format(new Date(date)) : "");

type Props = {
  /** the newest Congress the record holds a roll call in; null when it holds none */
  congress: number | null;
  treaties: SenateVote[]; ambassadors: SenateVote[]; arms: ArmsResolution[];
  /** the record's sources for the votes and bills shown */
  sources: ReactNode;
};

/** @return [JSX.Element] the whole World desk */
export function WorldDeskView({ congress, treaties, ambassadors, arms, sources }: Props) {
  const voted = arms.filter((a) => a.votes.length > 0);
  const unvoted = arms.filter((a) => a.votes.length === 0);
  return (
    <div className={`wide ${styles.desk}`}>
      <section className={styles.opening}>
        <div className={styles.openingText}>
          <span className={styles.kicker}>{OPENING.kicker}</span>
          <h1>{OPENING.title}</h1>
          <p className={styles.lede}>{OPENING.dek}</p>
          <div className={styles.actions}>
            <a className={styles.primary} href="/world/war-monitor">Enter the War Monitor</a>
            <a className={styles.secondary} href="/shows/among-nations">Watch Among Nations</a>
          </div>
        </div>
        <div className={`${styles.card} ${styles.powers}`}>
          <span className={`${styles.kicker} ${styles.green}`}>Who holds which power</span>
          {POWERS.map((p) => (
            <div key={p.who} className={styles.power}>
              <span className={styles.powerHead}><span className={styles.who}>{p.who}</span><span className={styles.cite}>{p.cite}</span></span>
              <span className={styles.line}>{p.line}</span>
              {p.quotes.map((q) => <span key={q} className={styles.quote}>{`“${q}”`}</span>)}
            </div>
          ))}
          <a className={styles.source} href={POWERS_SOURCE.url} rel="noreferrer">The Constitution, in the National Archives transcription</a>
        </div>
      </section>

      <section aria-labelledby="world-treaties" className={styles.section}>
        <div className={styles.head}>
          <span className={styles.kicker}>Advice and consent</span>
          <h2 id="world-treaties">The Senate’s treaty votes</h2>
          <p className={styles.note}>The Senate’s latest votes on a resolution of ratification, newest first, each in the Senate’s own words.</p>
        </div>
        <div className={styles.split}>
          {treaties.length === 0 ? <p className={styles.empty}>The record holds no treaty vote yet.</p> : (
            <ol className={styles.rows}>
              {treaties.map((v) => <SenateRow key={v.id} vote={v} />)}
            </ol>
          )}
          <aside className={`${styles.card} ${styles.twoThirds}`} aria-labelledby="world-two-thirds">
            <span id="world-two-thirds" className={styles.kicker}>{TWO_THIRDS.question}</span>
            <p className={styles.answer}>{TWO_THIRDS.answer}</p>
            <p className={styles.line}>{TWO_THIRDS.line}</p>
            <p className={styles.figureLine}><span className={styles.figure}>{TWO_THIRDS.figure}</span><span>{TWO_THIRDS.caption}</span></p>
            <a className={styles.source} href={TWO_THIRDS.source.url} rel="noreferrer">{`${TWO_THIRDS.source.publisher}: ${TWO_THIRDS.source.title}`}</a>
          </aside>
        </div>
      </section>

      <section aria-labelledby="world-deals" className={styles.section}>
        <div className={styles.head}>
          <span className={styles.kicker}>Three kinds of promise</span>
          <h2 id="world-deals">The deals that never reach the Senate</h2>
          <p className={styles.note}>Presidents often make agreements with other countries that never go to the Senate. The difference is who has to approve them.</p>
        </div>
        <div className={styles.cards}>
          {PROMISES.map((p) => (
            <article key={p.kind} className={styles.card}>
              <span className={`${styles.kicker} ${styles.green}`}>{p.approval}</span>
              <h3>{p.kind}</h3>
              <p className={styles.line}>{p.line}</p>
              <a className={styles.source} href={p.source.url} rel="noreferrer">{p.cite}</a>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="world-ambassadors" className={styles.section}>
        <div className={styles.head}>
          <span className={styles.kicker}>Nominations</span>
          <h2 id="world-ambassadors">Ambassadors and envoys</h2>
          <p className={styles.note}>{AMBASSADORS.line} <a href={AMBASSADORS.source.url} rel="noreferrer">What a chargé d’affaires is</a></p>
        </div>
        {congress === null || ambassadors.length === 0 ? (
          <p className={styles.empty}>The record holds no confirmation vote on an ambassador or envoy yet.</p>
        ) : (
          <>
            <p className={styles.note}>{`The Senate’s roll calls in the ${congressName(congress)} on a single nomination to an ambassador’s or a representative’s post, newest first.`}</p>
            <ol className={styles.rows}>
              {ambassadors.map((v) => <SenateRow key={v.id} vote={v} />)}
            </ol>
            <p className={styles.small}>{AMBASSADORS.enBloc}</p>
          </>
        )}
      </section>

      <section aria-labelledby="world-war" className={styles.section}>
        <div className={styles.headRow}>
          <div className={styles.head}>
            <span className={`${styles.kicker} ${styles.blue}`}>War powers</span>
            <h2 id="world-war">Where force has been used, and on whose authority</h2>
            <p className={styles.note}>The Constitution gives Congress the power to declare war and makes the President commander in chief. A 1973 law sets the clock between them.</p>
          </div>
          <a className={styles.enter} href="/world/war-monitor">Enter the station</a>
        </div>
        <div className={styles.station}>
          <div className={styles.stationHead}><span className={styles.stationName}>War Monitor</span><span>Use of force · 2025 · as reported to Congress</span></div>
          <ol className={styles.places}>
            {PLACES.map((p) => (
              <li key={p.id}><span className={styles.code}>{p.code}</span><span className={styles.place}>{p.name}</span><span className={styles.authority} data-authority={p.authority}>{AUTHORITIES[p.authority].label}</span></li>
            ))}
          </ol>
          <ol className={styles.clock} aria-label="The War Powers clock">
            {CLOCK.map((c) => <li key={c.span}><span className={styles.span}>{c.span}</span><span>{c.what}</span></li>)}
          </ol>
        </div>
      </section>

      <section aria-labelledby="world-arms" className={styles.section}>
        <div className={styles.head}>
          <span className={styles.kicker}>The purse abroad · arms sales</span>
          <h2 id="world-arms">{ARMS.title}</h2>
          <p className={styles.note}>{ARMS.line} <a href={ARMS.source.url} rel="noreferrer">{ARMS.cite}</a></p>
        </div>
        {congress === null || arms.length === 0 ? (
          <p className={styles.empty}>The record holds no resolution to block an arms sale yet.</p>
        ) : (
          <>
            <p className={styles.note}>{`${arms.length} ${arms.length === 1 ? "resolution" : "resolutions"} filed in the ${congressName(congress)} to block a sale, ${voted.length} with a roll call.`}</p>
            {voted.length > 0 && (
              <ol className={styles.resolutions}>
                {voted.map((a) => (
                  <li key={a.id}>
                    <Resolution bill={a} />
                    <ol className={styles.rows}>
                      {a.votes.map((v) => (
                        <li key={v.id} className={styles.row}>
                          <span className={styles.date}>{day(v.date)}</span>
                          <span className={styles.what}><a href={`/votes/${v.id}`}>{v.question}</a><span className={styles.result}>{`${v.chamber} · ${v.result ?? ""}`}</span></span>
                          <Tally yea={v.yea} nay={v.nay} />
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            )}
            {unvoted.length > 0 && (
              <details className={styles.more}>
                <summary>{`Filed with no roll call (${unvoted.length})`}</summary>
                <ul className={styles.filed}>
                  {unvoted.map((a) => <li key={a.id}><Resolution bill={a} /></li>)}
                </ul>
              </details>
            )}
          </>
        )}
      </section>

      <Epigraph cite={EPIGRAPH.cite} text={EPIGRAPH.text} gloss={EPIGRAPH.gloss} />

      <section aria-labelledby="world-sources" className={styles.section}>
        <div className={styles.head}><h2 id="world-sources">Where this comes from</h2></div>
        <ul className={styles.sources}>
          {SOURCES.map((s) => (
            <li key={s.url}><span className={styles.kicker}>{s.publisher}</span><a href={s.url} rel="noreferrer">{s.title}</a></li>
          ))}
          <li><span className={styles.kicker}>The War Monitor</span><a href="/world/war-monitor">The places, the clock and their sources, on the station’s page</a></li>
        </ul>
        {sources}
      </section>
    </div>
  );
}

/** One Senate roll call: its date, the Senate's words linking to the roll call, its result, the vote required and the tally. */
function SenateRow({ vote }: { vote: SenateVote }) {
  return (
    <li className={styles.row}>
      <span className={styles.date}>{day(vote.date)}</span>
      <span className={styles.what}>
        <a href={`/votes/${vote.id}`}>{vote.motion}</a>
        <span className={styles.result}>{vote.threshold ? `${vote.result ?? ""} · Required: ${vote.threshold}` : vote.result}</span>
      </span>
      <Tally yea={vote.yea} nay={vote.nay} />
    </li>
  );
}

function Tally({ yea, nay }: { yea: number | null; nay: number | null }) {
  return <span className={styles.tally}>{yea !== null && nay !== null && <><span className={styles.yea}>{yea}</span>–<span className={styles.nay}>{nay}</span></>}</span>;
}

function Resolution({ bill }: { bill: ArmsResolution }) {
  return (
    <span className={styles.resolution}>
      <a className={styles.identifier} href={`/bills/${bill.id}`}>{bill.identifier}</a>
      <span className={styles.title}>{bill.title}</span>
      {bill.introduced && <span className={styles.date}>{`Filed ${day(bill.introduced)}`}</span>}
    </span>
  );
}
