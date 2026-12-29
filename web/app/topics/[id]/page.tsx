import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VoteCard } from "../../../components/EntryCard.tsx";
import { OfficialWord } from "../../../components/OfficialWord.tsx";
import { ReportClock } from "../../../components/ReportClock.tsx";
import { Sources } from "../../../components/Sources.tsx";
import { TopicFacts } from "../../../components/TopicFacts.tsx";
import { topicPage } from "../../../lib/db/topic.ts";
import { easternToday } from "../../../lib/dates.ts";
import { keyDateLine, warPowersClock } from "../../../lib/topic.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const page = await topicPage((await params).id);
  return page ? { title: `${page.topic.name} · Shining Beacon Media` } : {};
}

/** A topic's page: what is known, with the law's clock when it runs, where it stands, the board of its bills, and every roll call on them, all read from the record.
 * There is no artboard for it yet. */
export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const page = await topicPage((await params).id);
  if (!page) notFound();
  const { topic, bills, votes, facts, official } = page;
  const clock = warPowersClock(facts);
  const laws = bills.filter((b) => b.lawNumber);

  return (
    <div className="wide">
      <header>
        {topic.kicker && <span className="eyebrow gold">{topic.kicker}</span>}
        <h1>{topic.name}</h1>
        {topic.line && <p className="lead">{topic.line}</p>}
        {topic.closed && <p className="small">This topic is closed. The page is kept as it stood.</p>}
      </header>

      {facts.length > 0 && (
        <section aria-labelledby="known-h" className="member-section">
          <div className="section-head"><h2 id="known-h">What’s known, and who says it</h2></div>
          <TopicFacts facts={facts} />
        </section>
      )}
      {official && (
        <section aria-labelledby="official-h" className="member-section">
          <div className="section-head"><h2 id="official-h">From the U.S. government</h2></div>
          <OfficialWord official={official} />
        </section>
      )}
      {clock && (
        <section aria-labelledby="clock-h" className="member-section">
          <div className="section-head"><h2 id="clock-h">The law’s clock</h2></div>
          <ReportClock clock={clock} asOf={Date.now()} />
        </section>
      )}

      <section aria-labelledby="stands-h" className="member-section">
        <div className="section-head"><h2 id="stands-h">Where it stands</h2></div>
        {topic.keyDate && (
          <p className="lead">
            {keyDateLine(topic.keyDateLabel!, topic.keyDate, easternToday())}{" "}
            <a className="small" href={topic.keyDateSource!} rel="noreferrer">Source</a>
          </p>
        )}
        {laws.length > 0 ? (
          <ul>
            {laws.map((b) => (
              <li key={b.id}><a href={`/bills/${b.id}`}><span className="mono">{b.identifier}</span> {b.title}</a> is Public Law {b.lawNumber}.</li>
            ))}
          </ul>
        ) : <p className="small">None of this topic’s bills is law.</p>}
      </section>

      <section aria-labelledby="board-h" className="member-section">
        <div className="section-head"><h2 id="board-h">The board</h2></div>
        {bills.length > 0 ? (
          <div className="table-wrap">
            <table className="record">
              <thead><tr><th scope="col">Bill</th><th scope="col">How far</th><th scope="col">Where it stands, in its record’s words</th><th scope="col">Newest step</th></tr></thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id}>
                    <td><a className="question" href={`/bills/${b.id}`}><span className="mono">{b.identifier}</span>{b.title}</a></td>
                    <td>{b.stepName}</td>
                    <td>{b.statusText}</td>
                    <td className="mono">{b.lastAction ? DATE.format(new Date(b.lastAction)) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="small">No bill has been added to this topic yet.</p>}
      </section>

      <section aria-labelledby="votes-h" className="member-section">
        <div className="section-head"><h2 id="votes-h">The votes</h2></div>
        {votes.length > 0
          ? <div className="entries">{votes.map((v) => <VoteCard key={v.id} vote={v} />)}</div>
          : <p className="small">The record holds no roll call on this topic’s bills.</p>}
      </section>

      <Sources ids={votes.map((v) => v.sourceId)} />
    </div>
  );
}
