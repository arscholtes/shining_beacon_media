import type { FrontCard } from "../lib/front.ts";

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

/**
 * The front page's events after the lead, by score: the first three as cards, each with up to two of its other items linked
 * under it, then the rest as text lines (kicker, headline, date). It holds still; nothing moves until a reader reloads.
 * @param cards [FrontCard[]] the events drawn as cards
 * @param lines [FrontCard[]] the events drawn as text lines
 * @return [JSX.Element | null] the list; nothing when the record has no events for it
 */
export function FrontList({ cards, lines }: { cards: FrontCard[]; lines: FrontCard[] }) {
  if (cards.length + lines.length === 0) return null;
  return (
    <section className="front-list" aria-label="More from the record">
      <div className="front-cards">
        {cards.map((c) => (
          <article className="front-card" key={c.key}>
            <span className="eyebrow gold">{c.kicker}</span>
            <h3><a href={c.href}>{c.headline}</a></h3>
            <p className="dek">{c.summary}</p>
            <p className="small"><span className="mono">{DAY.format(new Date(c.at))}</span>{c.byline && <> · {c.byline}</>}</p>
            {c.more.length > 0 && <ul className="front-more">{c.more.map((m) => <li key={m.href}><a href={m.href}>{m.label}</a></li>)}</ul>}
          </article>
        ))}
      </div>
      {lines.length > 0 && (
        <ul className="front-lines">
          {lines.map((l) => (
            <li className="front-line" key={l.key}>
              <span className="eyebrow">{l.kicker}</span> <a href={l.href}>{l.headline}</a> <span className="mono small">{DAY.format(new Date(l.at))}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
