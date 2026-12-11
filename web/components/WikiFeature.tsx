import type { OnThisDayRollCall } from "../lib/db/wiki.ts";
import { congressSlug } from "../lib/wiki.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/**
 * The front page's Congressional Wiki panel: one roll call taken on today's date in an earlier year, its bill, question
 * and result in the source's words, and its count. It links to the wiki page of the Congress that took it.
 * @param vote [OnThisDayRollCall | null] the roll call, or null when the record holds none for the day
 */
export function WikiFeature({ vote }: { vote: OnThisDayRollCall | null }) {
  if (!vote) return null;
  const bill = vote.bill && (vote.billTitle ? `${vote.bill}, ${vote.billTitle}` : vote.bill);
  const asked = vote.question && (vote.result ? `${vote.question}: ${vote.result}` : vote.question);
  return (
    <a className="panel wiki" href={`/wiki/${congressSlug(vote.congress)}`}>
      <span className="eyebrow">From the Congressional Wiki · On this day</span>
      <span className="headline">{`${DATE.format(new Date(vote.date))} · ${vote.chamber}`}</span>
      {bill && <span className="dek">{bill}</span>}
      {asked && <span className="dek">{asked}</span>}
      {vote.yea !== null && vote.nay !== null && (
        <span className="tally mono"><span className="yea-text">{`Yea ${vote.yea}`}</span><span className="nay-text">{`Nay ${vote.nay}`}</span></span>
      )}
    </a>
  );
}
