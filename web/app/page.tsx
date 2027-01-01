import { redirect } from "next/navigation";
import { Docket, DocketLine } from "../components/Docket.tsx";
import { FrontList } from "../components/FrontList.tsx";
import { ForYou } from "../components/ForYou.tsx";
import { BillCard, VoteCard } from "../components/EntryCard.tsx";
import { Epigraph } from "../components/Epigraph.tsx";
import { Sources } from "../components/Sources.tsx";
import { TopStory } from "../components/TopStory.tsx";
import { WikiFeature } from "../components/WikiFeature.tsx";
import { frontItems } from "../lib/db/front.ts";
import { chamberStatuses, counts, latestBills, latestVotes, nextCongress } from "../lib/db/home.ts";
import { locationOf } from "../lib/db/reader.ts";
import { shows } from "../lib/db/record.ts";
import { BRANCHES } from "../lib/nav.ts";
import { onThisDay } from "../lib/db/wiki.ts";
import { viewer } from "../lib/viewer.ts";
import { easternToday } from "../lib/dates.ts";
import { lineupTitle } from "../lib/shows.ts";
import { ShowStatus } from "../components/ShowStatus.tsx";
import { front, quietLead } from "../lib/front.ts";

const number = (n: number) => n.toLocaleString("en-US");
/** The lead this server last drew, so the log says when it changes and how often the docket leads. */
let lastLead: string | null = null;

export default async function Home() {
  const reader = await viewer();
  if (reader) {
    const divisions = await locationOf(reader.userId);
    if (!divisions.length) redirect("/start");
    return <ForYou userId={reader.userId} divisions={divisions} />;
  }
  const now = new Date();
  const today = easternToday(now);
  const [votes, bills, record, slate, chambers, items, next, [past]] = await Promise.all([
    latestVotes(3), latestBills(3), counts(today), shows(), chamberStatuses(), frontItems(now), nextCongress(today),
    onThisDay(today, { limit: 1 }),
  ]);
  const page = front(items, now);
  const leading = page.lead?.key ?? "the docket";
  if (leading !== lastLead) console.log(`front page: ${leading} leads, after ${lastLead ?? "a restart"}`);
  lastLead = leading;
  const read = [...votes, ...bills, ...chambers, ...(past ? [past] : [])].map((row) => row.sourceId);

  return (
    <div className="wide home">
      <div className="front">
        <TopStory lead={page.lead} quiet={quietLead(chambers, next, votes[0]?.date ?? null, now)} />
        <DocketLine chambers={chambers} now={now} />
        <FrontList cards={page.cards} lines={page.lines} />
        <Docket chambers={chambers} next={next} />
      </div>

      <section className="panel">
        <span className="eyebrow blue">Yours</span>
        <h2>Who represents you?</h2>
        <p>Enter your address once to see everyone who represents you in Congress and your statehouse. We keep your districts, never the address.</p>
        <a className="button primary" href="/start">Find my representatives</a>
      </section>

      <section>
        <div className="section-head">
          <div><span className="eyebrow blue">On air</span><h2>{lineupTitle(slate.length)}</h2></div>
          <a href="/shows" className="more">The lineup</a>
        </div>
        <div className="shows">
          {slate.map((s) => (
            <a key={s.id} href={`/shows/${s.id}`} className="panel">
              <span className="headline">{s.name}</span><span className="dek">{s.covers}</span><ShowStatus show={s} />
            </a>
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <div><span className="eyebrow blue">From the record</span><h2>The latest entries</h2>
            <p>The newest roll calls and bills, each as its source recorded it.</p></div>
          <a href="/entries" className="more">See every entry type</a>
        </div>
        {votes.length + bills.length ? (
          <div className="entries">
            {votes.map((v) => <VoteCard key={v.id} vote={v} />)}
            {bills.map((b) => <BillCard key={b.id} bill={b} />)}
          </div>
        ) : <p className="small">No roll calls or bills are loaded yet.</p>}
      </section>

      <section>
        <div className="section-head"><div><span className="eyebrow blue">The whole government</span><h2>By branch</h2></div></div>
        <dl className="record-counts">
          <div><dt>Bills</dt><dd>{number(record.bills)}</dd></div>
          <div><dt>Roll calls</dt><dd>{number(record.votes)}</dd></div>
          <div><dt>Committees</dt><dd>{number(record.committees)}</dd></div>
          <div><dt>Legislators in office</dt><dd>{number(record.legislators)}</dd></div>
        </dl>
        <div className="branches">
          {BRANCHES.map((b) => (
            <nav key={b.title} className="panel" aria-label={b.title}>
              <span className="eyebrow gold">{b.kicker}</span>
              <h3>{b.title}</h3>
              {b.links.map((l) => <a key={l.label} href={l.href}>{l.label}</a>)}
            </nav>
          ))}
        </div>
      </section>

      <Epigraph
        cite="U.S. Constitution · Article I, Section 5"
        text="Each House shall keep a Journal of its Proceedings, and from time to time publish the same, excepting such Parts as may in their Judgment require Secrecy; and the Yeas and Nays of the Members of either House on any question shall, at the Desire of one fifth of those Present, be entered on the Journal."
        gloss="The Constitution’s own transparency rule. Every vote we publish comes from that Journal."
      />

      <WikiFeature vote={past ?? null} />

      <Sources ids={read} />
    </div>
  );
}
