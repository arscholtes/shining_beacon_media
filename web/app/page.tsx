import { redirect } from "next/navigation";
import { ForYou } from "../components/ForYou.tsx";
import { BillCard, VoteCard } from "../components/EntryCard.tsx";
import { Epigraph } from "../components/Epigraph.tsx";
import { SampleTag } from "../components/SampleTag.tsx";
import { Sources } from "../components/Sources.tsx";
import { chamberStatuses, counts, latestBills, latestVotes } from "../lib/db/home.ts";
import { locationOf } from "../lib/db/reader.ts";
import { shows } from "../lib/db/record.ts";
import { BRANCHES } from "../lib/nav.ts";
import { DOCKET, EXPLAINERS, TOP_STORY, WIKI_FEATURE } from "../lib/sample.ts";
import { viewer } from "../lib/viewer.ts";
import { easternToday } from "../lib/dates.ts";

const number = (n: number) => n.toLocaleString("en-US");

export default async function Home() {
  const reader = await viewer();
  if (reader) {
    const divisions = await locationOf(reader.userId);
    if (!divisions.length) redirect("/start");
    return <ForYou userId={reader.userId} divisions={divisions} />;
  }
  const today = easternToday();
  const [votes, bills, record, slate, chambers] = await Promise.all([latestVotes(3), latestBills(3), counts(today), shows(), chamberStatuses()]);
  const read = [...votes, ...bills, ...chambers].map((row) => row.sourceId);

  return (
    <div className="wide home">
      <section className="lead">
        <a className="top-story" href={TOP_STORY.href}>
          <SampleTag />
          <span className="eyebrow gold">{TOP_STORY.kicker}</span>
          <h1>{TOP_STORY.title}</h1>
          <span className="dek">{TOP_STORY.dek}</span>
        </a>
        <aside className="docket panel">
          <div className="panel-head"><span className="eyebrow blue">The docket</span><SampleTag /></div>
          {DOCKET.map((d) => (
            <a key={d.month + d.day} href={d.href} className="docket-row">
              <span className="date-chip"><span className="mono">{d.month}</span><span className="day">{d.day}</span></span>
              <span>{d.text}</span>
            </a>
          ))}
          <a href="/calendar" className="more">Full calendar</a>
        </aside>
      </section>

      <section className="explainers">
        {EXPLAINERS.map((e) => (
          <a key={e.title} href={e.href}>
            <span className="eyebrow blue">{e.kicker} <SampleTag /></span>
            <span className="headline">{e.title}</span>
            <span className="dek">{e.dek}</span>
          </a>
        ))}
      </section>

      <Epigraph
        cite="U.S. Constitution · Article I, Section 5"
        text="Each House shall keep a Journal of its Proceedings, and from time to time publish the same, excepting such Parts as may in their Judgment require Secrecy; and the Yeas and Nays of the Members of either House on any question shall, at the Desire of one fifth of those Present, be entered on the Journal."
        gloss="The Constitution’s own transparency rule. Every vote we publish comes from that Journal."
      />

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

      <section>
        <div className="section-head">
          <div><span className="eyebrow blue">On air</span><h2>{slate.length === 6 ? "Six shows" : "Our shows"}</h2></div>
          <a href="/shows" className="more">The lineup and schedule</a>
        </div>
        <div className="shows">
          {slate.map((s) => (
            <a key={s.id} href={`/shows/${s.id}`} className="panel">
              <span className="headline">{s.name}</span><span className="dek">{s.covers}</span><span className="mono">{s.slot}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="pair">
        <div className="panel">
          <span className="eyebrow blue">Yours</span>
          <h2>Who represents you?</h2>
          <p>Enter your address once to see everyone who represents you in Congress and your statehouse. We keep your districts, never the address.</p>
          <a className="button primary" href="/start">Find my representatives</a>
        </div>
        <a className="panel wiki" href={WIKI_FEATURE.href}>
          <span className="eyebrow">From the Congressional Wiki <SampleTag /></span>
          <span className="headline">{WIKI_FEATURE.title}</span>
          <span className="dek">{WIKI_FEATURE.dek}</span>
          <span className="tally mono"><span className="yea-text">Yea {WIKI_FEATURE.yea}</span><span className="nay-text">Nay {WIKI_FEATURE.nay}</span></span>
        </a>
      </section>

      <Sources ids={read} />
    </div>
  );
}
