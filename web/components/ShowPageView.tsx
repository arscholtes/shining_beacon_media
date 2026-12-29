import type { CSSProperties } from "react";
import type { Strip } from "../lib/backstage.ts";
import { benchSeats } from "../lib/courts.ts";
import { easternToday } from "../lib/dates.ts";
import type { Justice } from "../lib/db/courts.ts";
import type { Episode, RollCall, Segment } from "../lib/db/onair.ts";
import type { Show } from "../lib/db/record.ts";
import { CHANNEL, DIVISION, HOUSE_RULES, SHOW_PAGES, type ShowFace } from "../lib/shows.ts";
import { skitsOf } from "../lib/stage.ts";
import { AUTHORITIES, CLOCK, PLACES } from "../lib/war-monitor.ts";
import styles from "./ShowPageView.module.css";
import { ShowStatus } from "./ShowStatus.tsx";
import { SkitCards } from "./SkitCards.tsx";
import { StudioBackdrop } from "./StudioBackdrop.tsx";
import { StudioStory } from "./StudioStory.tsx";
import { StudioStretch } from "./StudioStretch.tsx";
import { StudioDirectory } from "./StudioDirectory.tsx";
import { VideoCard } from "./VideoCard.tsx";

/** What a show page's signature segment draws from the record: the War Monitor, roll calls, the bench, or only a link. */
export type Signature =
  | { kind: "war-monitor" }
  | { kind: "division"; votes: RollCall[] }
  | { kind: "bench"; justices: Justice[] }
  | { kind: "link" };

/** `fonts` is the class that loads the shows' display faces; the page passes it so this stays the frame's direct child. */
type Props = {
  show: Show; lineup: Show[]; rundown: Segment[]; episodes: Episode[]; signature: Signature; fonts?: string;
  /** the week's Backstage strips up to today, from every studio */
  week?: Strip[];
  /** every strip set in this studio up to today, newest first, and the words on what has happened there so far */
  story?: Strip[]; soFar?: string | null;
  /** today in Eastern time, YYYY-MM-DD */
  today?: string;
};

/** The CSS font each display face is, as the show page loads it; Libre Caslon is the site's own display face. */
export const FACES: Record<ShowFace, string> = {
  caslon: "var(--font-display)", barlow: "var(--font-barlow)", pinyon: "var(--font-pinyon)", cinzel: "var(--font-cinzel)",
  besley: "var(--font-besley)", marcellus: "var(--font-marcellus)", "old-standard": "var(--font-old-standard)",
};
/** How many episodes the Episodes list shows after the latest; the rest are on the channel. Twelve fill two, three or four columns. */
const EPISODES_LISTED = 12;
const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** A show's page, built from its show board, in its studio: hero, the studio with the latest episode on its screen, rundown, episodes, signature segment, about, house rules and the studio directory. */
export function ShowPageView({ show, lineup, rundown, episodes, signature, fonts = "", week = [], story = [], soFar = null, today = easternToday() }: Props) {
  const copy = SHOW_PAGES[show.id];
  if (!copy) throw new Error(`No show board words for "${show.id}": add them to SHOW_PAGES in lib/shows.ts`);
  const [latest, ...older] = episodes, strip = week.find((s) => s.date === today) ?? null;
  const youtube = copy.playlist ?? CHANNEL;
  const theme = { "--show-accent": copy.accent, "--show-ground": copy.ground } as CSSProperties;

  return (
    <div className={`wide ${styles.page} ${fonts}`} style={theme}>
      <StudioBackdrop showId={show.id} strip={strip} />
      <nav aria-label={`${show.name}: sections`} className={styles.menu}>
        <a href="/shows">All shows</a>
        <a href="#latest">Watch</a>{story.length > 0 && <a href="#story">Story</a>}<a href="#how-it-runs">How it runs</a><a href="#episodes">Episodes</a>
        <a href={`#${copy.signature.id}`}>{copy.signature.name}</a><a href="#about">About</a>
      </nav>

      <header className={styles.hero}>
        <div className={styles.heroText}>
          <span className={`eyebrow ${styles.kicker}`}>{copy.kicker}</span>
          <h1 className={styles.wordmark}>
            {copy.wordmark.map((part, i) => <span key={part.text}>{i > 0 && " "}<span style={{ fontFamily: `${FACES[part.face]}, Georgia, serif` }}>{part.text}</span></span>)}
          </h1>
          <p className={styles.tagline}>{copy.tagline}</p>
          <p>{copy.about}</p>
          <ShowStatus show={show} />
          <div className={styles.actions}>{latest && <a href="#latest" className="button primary">Watch the latest</a>}<a href={youtube} rel="noreferrer">YouTube</a></div>
        </div>
        <figure className={styles.founding}>
          <figcaption className="eyebrow gold">{copy.founding.cite}</figcaption>
          <blockquote><p>{copy.founding.text}</p></blockquote>
        </figure>
      </header>

      <StudioStretch showId={show.id} showName={show.name} today={today} strip={strip} episode={latest ?? null} skits={skitsOf(show.id, today, week)} />

      <StudioStory strips={story} soFar={soFar} />

      <section id="how-it-runs" aria-labelledby="rundown-h">
        <div className="section-head"><div><span className="eyebrow">How an episode runs</span><h2 id="rundown-h">The rundown</h2></div></div>
        <p className="small">The same order every time, so you always know where you are.</p>
        <ol className={styles.rundown}>
          {rundown.map((s, i) => (
            <li key={s.name}><span className={styles.step}>{i + 1}</span><strong>{s.name}</strong><span>{s.about}</span><span className={styles.minutes}>{`${s.minutes} min`}</span></li>
          ))}
        </ol>
      </section>

      <section id="episodes" aria-labelledby="episodes-h">
        <div className="section-head"><h2 id="episodes-h">Episodes</h2></div>
        {older.length > 0
          ? <div className={styles.cards}>{older.slice(0, EPISODES_LISTED).map((e) => <VideoCard key={e.id} episode={e} />)}</div>
          : <p className="small">{latest ? "The latest episode is the only one so far." : "Episodes appear here once they are published."}</p>}
        {older.length > EPISODES_LISTED && <a href={youtube} className={styles.more} rel="noreferrer">More episodes on YouTube</a>}
      </section>

      <SkitCards strips={story} most={EPISODES_LISTED} />

      <section id={copy.signature.id} aria-labelledby="signature-h" className={styles.signature}>
        <div className="section-head"><div><span className="eyebrow">Signature segment</span><h2 id="signature-h">{copy.signature.name}</h2></div></div>
        <p>{copy.signature.line}</p>
        <SignatureBody signature={signature} />
        <a href={copy.signature.link.href} className={styles.more}>{copy.signature.link.label}</a>
      </section>

      <section id="about" aria-labelledby="about-h">
        <div className="section-head"><div><span className="eyebrow">About</span><h2 id="about-h">About the show</h2></div></div>
        <div className={styles.about}>
          <p>{copy.about}</p>
          <nav aria-label="Go deeper"><span className="eyebrow">Go deeper</span>{copy.deeper.map((l) => <a key={l.href + l.label} href={l.href}>{l.label}</a>)}</nav>
          <nav aria-label="Where to watch"><span className="eyebrow">Where to watch</span><a href="/live">Watch live, here</a><a href={youtube} rel="noreferrer">YouTube</a></nav>
        </div>
      </section>

      <section aria-labelledby="rules-h">
        <div className="section-head"><div><span className="eyebrow">House rules</span><h2 id="rules-h">What every show promises</h2></div></div>
        <ul className={styles.rules}>{HOUSE_RULES.map((r) => <li key={r.title}><strong>{r.title}</strong><span>{r.line}</span></li>)}</ul>
      </section>

      <section aria-labelledby="more-h">
        <div className="section-head"><div><span className="eyebrow">Keep watching</span><h2 id="more-h">More from the lineup</h2></div><a href="/shows" className="more">All shows</a></div>
        <StudioDirectory current={show.id} lineup={lineup} />
      </section>
    </div>
  );
}

/** The part of a signature segment drawn from the record. */
function SignatureBody({ signature }: { signature: Signature }) {
  switch (signature.kind) {
    case "war-monitor":
      return (
        <div className={styles.station}>
          <ol className={styles.places}>
            {PLACES.map((p) => <li key={p.id}><span className="mono">{p.code}</span><strong>{p.name}</strong><span className="mono">{AUTHORITIES[p.authority].label}</span></li>)}
          </ol>
          <ol className={styles.clock}>{CLOCK.map((c) => <li key={c.span}><strong>{c.span}</strong><span>{c.what}</span></li>)}</ol>
          <dl className={styles.authorities}>
            {[...new Set(PLACES.map((p) => p.authority))].map((a) => <div key={a}><dt className="mono">{AUTHORITIES[a].label}</dt><dd>{AUTHORITIES[a].note}</dd></div>)}
          </dl>
        </div>
      );
    case "division": {
      const held = new Map(signature.votes.map((v) => [v.id, v]));
      return (
        <>
          <ol className={styles.division}>
            {DIVISION.filter((d) => held.has(d.id)).map((d) => {
              const v = held.get(d.id)!;
              return (
                <li key={d.id}>
                  <a href={`/votes/${v.id}`}><strong>{d.label}</strong></a>
                  <span className="mono">{v.date && DAY.format(new Date(v.date))}</span>
                  <span className={styles.yea}>{`Yea ${v.yea}`}</span><span className={styles.nay}>{`Nay ${v.nay}`}</span>
                </li>
              );
            })}
          </ol>
          <p className="small">The counts are the record’s, from Voteview.</p>
        </>
      );
    }
    case "bench":
      return (
        <>
          <ol className={styles.bench}>
            {benchSeats(signature.justices.length).map((rank) => {
              const j = signature.justices[rank]!;
              return <li key={j.personId}><a href={`/courts/justices/${j.personId}`}><span className="eyebrow">{j.office}</span><strong>{j.name}</strong></a></li>;
            })}
          </ol>
          <p className="small">Seated as the Court sits: the Chief Justice in the middle, the associates alternately outward by seniority.</p>
        </>
      );
    case "link":
      return null;
  }
}
