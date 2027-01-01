import { ordinal } from "../lib/bill.ts";
import type { Chamber } from "../lib/db/home.ts";
import { nextGavel, shortStatus, statusLine, statusStamp } from "../lib/floor.ts";
import { congressSlug } from "../lib/wiki.ts";
import { NextGavel } from "./NextGavel.tsx";

const MONTH = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" });

/** @return [JSX.Element] the date chip for the day a stamp, YYYY-MM-DD or YYYY-MM-DDTHH:MM:SS as the source wrote it, falls on */
function DateChip({ stamp }: { stamp: string }) {
  const day = new Date(`${stamp.slice(0, 10)}T00:00:00Z`);
  return <span className="date-chip"><span className="mono">{MONTH.format(day)}</span><span className="day">{day.getUTCDate()}</span></span>;
}

/**
 * The front page's docket, from the record: a countdown to the next gavel, each chamber's floor status in the floor page's
 * words, and the day the next Congress begins.
 * @param chambers [Chamber[]] each chamber's newest sitting, as chamberStatuses returns them
 * @param next [{ number, startDate } | null] the next Congress, or null when the record has none
 */
export function Docket({ chambers, next }: { chambers: Chamber[]; next: { number: number; startDate: string } | null }) {
  const now = new Date();
  const gavel = nextGavel(chambers, now);
  return (
    <aside className="docket panel">
      <div className="panel-head"><span className="eyebrow blue">The docket</span></div>
      {gavel && <NextGavel gavel={gavel} seconds={false} from={now.getTime()} />}
      {chambers.map((c) => {
        const stamp = statusStamp(c);
        return (
          <a key={c.body} href="/floor" className="docket-row">
            {stamp ? <DateChip stamp={stamp} /> : <span className="date-chip" aria-hidden="true" />}
            <span><b>{c.name}</b>{` ${statusLine(c)}`}</span>
          </a>
        );
      })}
      {next && (
        <a href={`/wiki/${congressSlug(next.number)}`} className="docket-row">
          <DateChip stamp={next.startDate} />
          <span>{`The ${ordinal(next.number)} Congress begins.`}</span>
        </a>
      )}
      <a href="/calendar" className="more">Full calendar</a>
    </aside>
  );
}

/**
 * The docket in one line, for a phone's first screen: each chamber in or out in a few words, linking to the full calendar.
 * @param chambers [Chamber[]] each chamber's newest sitting, as chamberStatuses returns them
 * @param now [Date] the moment the line is for
 */
export function DocketLine({ chambers, now = new Date() }: { chambers: Chamber[]; now?: Date }) {
  return <a className="docket-line" href="/calendar">{chambers.map((c) => shortStatus(c, now)).join(" · ")}</a>;
}
