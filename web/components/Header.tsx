import { chamberStatuses, nextCongress } from "../lib/db/home.ts";
import { shows } from "../lib/db/record.ts";
import { openTopics } from "../lib/db/topic.ts";
import { daysUntil, statusLine } from "../lib/floor.ts";
import { HEADER_LINKS, HEADER_NAV } from "../lib/nav.ts";
import { viewer } from "../lib/viewer.ts";
import { ShowStatus } from "./ShowStatus.tsx";
import { easternToday } from "../lib/dates.ts";

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** The site's header: floor status from the record, the wordmark, the sections, and a tab for each open topic. */
export async function Header() {
  const today = easternToday();
  const [chambers, congress, slate, reader, topics] = await Promise.all([chamberStatuses(), nextCongress(today), shows(), viewer(), openTopics()]);
  return (
    <header className="site-header">
      <div className="ticker">
        <div className="wrap ticker-row">
          <span className="eyebrow gold">Floor status</span>
          {chambers.length ? chambers.map((c) => (
            <a key={c.body} href="/floor" className="ticker-item"><strong>{c.name}</strong> {statusLine(c)}</a>
          )) : <span className="ticker-item">No sitting days loaded yet.</span>}
          {congress && <span className="ticker-item mono">{daysUntil(congress.startDate, today)} days to the {ordinal(congress.number)} Congress</span>}
          <span className="ticker-links">{HEADER_LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}</span>
        </div>
      </div>
      <div className="wrap brand-row">
        <a href="/" className="brand" aria-label="Shining Beacon Media home">
          <span className="wordmark">Shining Beacon</span>
          <span className="motto">MEDIA · E PLURIBUS UNUM</span>
        </a>
        <span className="account">
          {reader ? <><a href="/">For you</a><a className="button" href="/you">Account</a></> : <a className="button" href="/sign-in">Sign in</a>}
        </span>
      </div>
      <nav aria-label="Sections" className="wrap sections">
        {HEADER_NAV.map((n) => n.href === "/shows" ? (
          <details key={n.href} className="shows-menu">
            <summary><span className="eyebrow">{n.kicker}</span>{n.label}</summary>
            <div className="shows-panel">
              {slate.map((s) => (
                <a key={s.id} href={`/shows/${s.id}`}><strong>{s.name}</strong><span>{s.covers}</span><ShowStatus show={s} /></a>
              ))}
              <a href="/shows">All shows</a>
              <a href="/backstage">Backstage</a>
            </div>
          </details>
        ) : (
          <a key={n.href} href={n.href}><span className="eyebrow">{n.kicker}</span>{n.label}</a>
        ))}
        {topics.map((t) => <a key={t.id} href={`/topics/${t.id}`}><span className="eyebrow">{t.kicker ?? "Following"}</span>{t.name}</a>)}
      </nav>
    </header>
  );
}
