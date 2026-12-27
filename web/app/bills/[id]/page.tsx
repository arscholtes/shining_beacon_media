import { notFound } from "next/navigation";
import { ArticlesAbout } from "../../../components/ArticlesAbout.tsx";
import { VoteCard } from "../../../components/EntryCard.tsx";
import { Epigraph } from "../../../components/Epigraph.tsx";
import { Sources } from "../../../components/Sources.tsx";
import { congressGovUrl, congressName, partySplit, summaryBlocks, type SummaryBlock } from "../../../lib/bill.ts";
import { billActions, billPage, billVotes } from "../../../lib/db/bill.ts";

// The same for every reader: rendered once every ten minutes and served from the server's memory in between.
export const dynamic = "force-static";
export const revalidate = 600;

const STEPS = ["Introduced", "Passed one chamber", "Passed both chambers", "Sent to the President", "Became law"];
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const dated = (date: string | null) => (date ? DATE.format(new Date(date)) : "—");
// A long summary shows its opening paragraphs and folds the rest away, so the roll calls and actions stay in reach.
const SUMMARY_LEAD = 3;

/** A bill's page: the bill as its source gives it, how far it has got, its summary, the roll calls on it, and every action. */
export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bill = await billPage(id);
  if (!bill) notFound();
  // GovInfo gives the address for recent bills only; it follows one pattern, so the same page is built for the rest.
  const congressPage = bill.url ?? congressGovUrl(bill.id);
  const [actions, votes] = await Promise.all([billActions(id), billVotes(id)]);
  const summary = summaryBlocks(bill.summary);
  const split = partySplit(bill.cosponsorParties);

  return (
    <div className="wide bill">
      <nav aria-label="Breadcrumb" className="small crumbs"><a href="/floor">The Floor</a> / <a href="/floor#bills">Bill tracker</a> / {bill.identifier}</nav>
      <header className="bill-head">
        <div className="bill-id">
          <p className="chips-row">
            <span className="chip mono">{bill.identifier}</span>
            <span className="chip stage">{bill.stepName}</span>
            <span className="small">{[bill.congress && congressName(bill.congress), bill.chamber].filter(Boolean).join(" · ")}</span>
          </p>
          <h1>{bill.title ?? bill.identifier}</h1>
          <p className="service">
            {bill.sponsor
              ? <>Sponsored by <a href={`/members/${bill.sponsor.id}`}>{bill.sponsor.name}</a>{bill.sponsor.party && <> ({[bill.sponsor.party, bill.sponsor.place].filter(Boolean).join(", ")})</>}</>
              : "No sponsor in the record"}
            {" · "}{bill.cosponsors} cosponsor{bill.cosponsors === 1 ? "" : "s"}{bill.introduced && <> · Introduced {dated(bill.introduced)}</>}
          </p>
        </div>
        {congressPage && <a className="button" href={congressPage} rel="noreferrer">On congress.gov ↗</a>}
      </header>

      <section aria-label="Progress" className="progress">
        <ol>
          {STEPS.map((name, i) => (
            <li key={name} className={i + 1 < bill.step ? "done" : i + 1 === bill.step ? "now" : ""}>
              <span className="mono">{String(i + 1).padStart(2, "0")}</span><span>{name}</span>
            </li>
          ))}
        </ol>
        {bill.statusText && <p className="small">Latest action, as the source gives it: {bill.statusText}</p>}
        {bill.lawNumber && <p className="small">Public Law {bill.lawNumber}</p>}
        <p className="small source-line">Our rule · five steps, read from the action codes in this bill’s history</p>
      </section>

      <div className="bill-body">
        <div className="bill-main">
          <section aria-labelledby="sum-h" className="member-section">
            <div className="section-head"><h2 id="sum-h">{bill.plainSummary ? "The short version" : "Summary"}</h2></div>
            {bill.plainSummary ? <p>{bill.plainSummary}</p>
              : summary.length > 0 ? (
                <>
                  {summary.slice(0, SUMMARY_LEAD).map((b, i) => <SummaryLine key={i} block={b} />)}
                  {summary.length > SUMMARY_LEAD && (
                    <details className="more-summary">
                      <summary>Read the whole summary ({summary.length - SUMMARY_LEAD} more paragraph{summary.length - SUMMARY_LEAD === 1 ? "" : "s"})</summary>
                      {summary.slice(SUMMARY_LEAD).map((b, i) => <SummaryLine key={i} block={b} />)}
                    </details>
                  )}
                  <p className="small source-line">The Congressional Research Service’s summary, as the bill’s status file gives it. Our own short version is not written yet.</p>
                </>
              ) : <p className="small">No summary has been published for this bill yet.</p>}
          </section>

          <section aria-labelledby="svv-h" className="member-section">
            <div className="section-head said"><h2 id="svv-h">Said vs. voted</h2></div>
            <p className="small">No stated positions on this bill are on record yet. Each one needs a public source, our saved copy of it, and a named editor’s approval.</p>
          </section>

          <section aria-labelledby="rc-h" className="member-section">
            <div className="section-head"><h2 id="rc-h">Roll calls on this bill</h2></div>
            {votes.length > 0
              ? <div className="entries">{votes.map((v) => <VoteCard key={v.id} vote={v} />)}</div>
              : <p className="small">No roll call is linked to this bill in the record.</p>}
          </section>

          <ArticlesAbout kind="bill" id={id} />

          <section aria-labelledby="tl-h" className="member-section">
            <div className="section-head"><h2 id="tl-h">Every action, in order</h2></div>
            {actions.length > 0 ? (
              <ol className="timeline">
                {actions.map((a, i) => (
                  <li key={i}>
                    <span className="mono">{dated(a.date)}{a.time && ` · ${a.time.slice(0, 5)}`}</span>
                    <span className="eyebrow">{a.recordedBy ?? ""}</span>
                    <span>{a.description}{a.rollCallUrl && <> · <a href={a.rollCallUrl} rel="noreferrer">Roll call ↗</a></>}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="small">No actions are listed for this bill.</p>}
            <p className="small source-line">Each action as the source lists it; the House floor and the Library of Congress often record the same step, and both are kept.</p>
          </section>
        </div>

        <aside aria-label="At a glance" className="glance">
          <dl>
            <div><dt>Cosponsors</dt><dd>{bill.cosponsors}{split && ` · ${split}`}{bill.withdrawn > 0 && ` · ${bill.withdrawn} withdrawn`}</dd></div>
            {bill.introducedAs && <div><dt>Introduced as</dt><dd>{bill.introducedAs}</dd></div>}
            {bill.congress && <div><dt>Congress</dt><dd>{congressName(bill.congress)}</dd></div>}
            {bill.chamber && <div><dt>Started in</dt><dd>{bill.chamber}</dd></div>}
            {bill.lawNumber && <div><dt>Law</dt><dd>Public Law {bill.lawNumber}</dd></div>}
          </dl>
        </aside>
      </div>

      <Epigraph cite="U.S. Constitution · Article I, Section 7"
        text="Every Bill which shall have passed the House of Representatives and the Senate, shall, before it become a Law, be presented to the President of the United States…"
        gloss="The tracker on this page follows that sentence, step by step." />
      <Sources ids={[bill.sourceId, ...votes.map((v) => v.sourceId)]} />
    </div>
  );
}

/** One paragraph or list item of the source's summary, as plain text. */
function SummaryLine({ block }: { block: SummaryBlock }) {
  return block.kind === "li" ? <p className="summary-item">• {block.text}</p> : <p>{block.text}</p>;
}
