import type { FrontCard } from "../lib/front.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });
/** Past this many characters a headline, usually a bill's official title, is drawn smaller so the lead keeps to the first screen. */
const LONG = 90;

/**
 * The front page's lead, holding the page's one headline. An event leads, headed by an article or by the record, with its
 * other items linked under it; on a quiet day, when nothing from the last three days may lead, the docket leads.
 * @param lead [FrontCard | null] the event that leads, as front() chose it; null on a quiet day
 * @param quiet [{ headline, summary }] the docket's headline and summary, shown when lead is null
 */
export function TopStory({ lead, quiet }: { lead: FrontCard | null; quiet: { headline: string; summary: string } }) {
  if (!lead) {
    return (
      <div className="top-story">
        <span className="eyebrow gold">The docket</span>
        <h1>{quiet.headline}</h1>
        <span className="dek">{quiet.summary}</span>
        <a href="/calendar" className="more">Full calendar</a>
      </div>
    );
  }
  return (
    <div className="top-story">
      <a className="top-story-main" href={lead.href}>
        <span className="eyebrow gold">{lead.kicker}</span>
        <h1 className={lead.headline.length > LONG ? "long" : undefined}>{lead.headline}</h1>
        <span className="dek">{lead.summary}</span>
        <span className="small"><span className="mono">{DATE.format(new Date(lead.at))}</span>{lead.byline && <> · {lead.byline}</>}</span>
      </a>
      {lead.more.length > 0 && (
        <ul className="front-more">{lead.more.map((m) => <li key={m.href}><a href={m.href}>{m.label}</a></li>)}</ul>
      )}
    </div>
  );
}
