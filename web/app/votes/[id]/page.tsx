import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArticlesAbout } from "../../../components/ArticlesAbout.tsx";
import { Epigraph } from "../../../components/Epigraph.tsx";
import { Sources } from "../../../components/Sources.tsx";
import { listedVoters, voteMembers, votePage } from "../../../lib/db/vote.ts";
import { resultText, voteTone } from "../../../lib/member.ts";
import { cardMetadata, votePreview } from "../../../lib/preview.ts";
import { answerGroups, rollLabel, statedTotalsText } from "../../../lib/vote.ts";

// The same for every reader: rendered once every ten minutes and served from the server's memory in between.
export const dynamic = "force-static";
export const revalidate = 600;

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
const NO_PARTY = "No party on record";
// The page and its link card read the same row, once per request.
const loadVote = cache((id: string) => votePage(id));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const vote = await loadVote((await params).id);
  if (!vote) notFound();
  const { title, description } = votePreview(vote);
  return cardMetadata(title, description);
}

/** A roll call's page, built from the designed vote card, bill page and vote colours: the vote as its source gives it, and
 * every member's answer. There is no artboard for it yet. */
export default async function VotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vote = await loadVote(id);
  if (!vote) notFound();
  const [members, listed] = await Promise.all([voteMembers(id), listedVoters(id)]);
  const groups = answerGroups(members);
  const counted = vote.yea !== null && vote.nay !== null;
  // Every party on the roll, largest first: a vote from 1845 has Whigs, and they are counted like anyone else.
  const parties = [...new Set(members.map((m) => m.party ?? NO_PARTY))];
  const byParty = parties.map((party) => {
    const of = members.filter((m) => (m.party ?? NO_PARTY) === party);
    return { party, size: of.length, yea: of.filter((m) => voteTone(m.option) === "yea").length, nay: of.filter((m) => voteTone(m.option) === "nay").length,
      other: of.filter((m) => !["yea", "nay"].includes(voteTone(m.option))).length };
  }).sort((a, b) => b.size - a.size || a.party.localeCompare(b.party));

  return (
    <div className="wide bill vote-page">
      <nav aria-label="Breadcrumb" className="small crumbs"><a href="/floor">The Floor</a>{vote.chamber && <> / {vote.chamber}</>} / Roll call</nav>
      <header className="bill-head">
        <div className="bill-id">
        <span className="eyebrow blue">{rollLabel(vote)}</span>
        <h1>{vote.question ?? vote.motion ?? "Roll call"}</h1>
        {vote.question && vote.motion && <p className="service">{vote.motion}</p>}
        <p className="service small">
          {vote.date && DATE.format(new Date(vote.date))}{vote.time && ` · ${vote.time} Eastern`}
          {vote.voteType && ` · ${vote.voteType}`}{vote.threshold && ` · ${vote.threshold} needed`}
          {vote.bill && <> · On <a href={`/bills/${vote.bill.id}`}>{vote.bill.identifier}</a> {vote.bill.title}</>}
        </p>
        </div>
      </header>

      <section aria-label="Result" className="panel vote-result">
        <span className="eyebrow">Result{vote.sourceId === "voteview" && " · as Voteview records it"}</span>
        <p className={`result-text ${vote.result ? "" : "faint"}`}>{resultText(vote.result)}</p>
        {counted && (
          <>
            <div className="votebar" role="img" aria-label={`Yea ${vote.yea}, nay ${vote.nay}, present ${vote.present ?? 0}, not voting ${vote.notVoting ?? 0}`}>
              <div className="yea" style={{ flexGrow: vote.yea! }} /><div className="nay" style={{ flexGrow: vote.nay! }} />
              <div className="nv" style={{ flexGrow: (vote.present ?? 0) + (vote.notVoting ?? 0) }} />
            </div>
            <p className="tally mono"><span className="yea-text">Yea {vote.yea}</span><span className="nay-text">Nay {vote.nay}</span>
              <span>Present {vote.present ?? 0}</span><span>Not voting {vote.notVoting ?? 0}</span></p>
          </>
        )}
        {vote.sourceId === "voteview" && <p className="small">These totals are counted from the members Voteview lists, not the chamber’s own tally.</p>}
        {vote.statedTotals && (
          <p className="small oddity">The source’s own totals differ from its list of members: <strong>{statedTotalsText(vote.statedTotals)}</strong>.
            Both are kept as published; the members below are the list.</p>
        )}
        {vote.sourceNote && (
          <p className="small oddity">The source says: “{vote.sourceNote}” Its list of members for this vote is a placeholder, so none is shown.</p>
        )}
      </section>

      {byParty.length > 0 && (
        <section aria-labelledby="party-h" className="member-section">
          <div className="section-head"><h2 id="party-h">By party</h2></div>
          <div className="table-wrap">
            <table className="record">
              <thead><tr><th scope="col">Party</th><th scope="col">Yea</th><th scope="col">Nay</th><th scope="col">Other answers</th></tr></thead>
              <tbody>{byParty.map((p) => <tr key={p.party}><td>{p.party}</td><td className="mono">{p.yea}</td><td className="mono">{p.nay}</td><td className="mono">{p.other}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="small source-line">Each member’s party is their party in the chamber on the day of the vote.</p>
        </section>
      )}

      <section aria-labelledby="who-h" className="member-section">
        <div className="section-head"><h2 id="who-h">How each member voted</h2></div>
        {groups.length === 0 && listed.length === 0 && <p className="small">No member’s answer is on record for this vote.</p>}
        <div className="answer-groups">
          {groups.map((g) => (
            <div key={g.option} className="answer-group">
              <h3><span className={`vote ${voteTone(g.option)}`}>{g.option}</span> <span className="mono">{g.members.length}</span></h3>
              <ul>
                {g.members.map((m) => (
                  <li key={m.personId}>
                    <a href={`/members/${m.personId}`}>{m.name}</a>
                    <span className="small"> {[m.party, m.place].filter(Boolean).join(", ")}{m.withParty === false && " · broke with party"}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {listed.length > 0 && (
          <div className="answer-group listed">
            <h3>Listed by the source, not matched to a member we hold</h3>
            <ul>{listed.map((l) => <li key={`${l.scheme}:${l.value}`}>{l.name ?? l.value}<span className="small"> {[l.party, l.state].filter(Boolean).join(", ")} · {l.option}</span></li>)}</ul>
          </div>
        )}
      </section>

      <ArticlesAbout kind="vote_event" id={id} />

      <Epigraph cite="U.S. Constitution · Article I, Section 5"
        text="…the Yeas and Nays of the Members of either House on any question shall, at the Desire of one fifth of those Present, be entered on the Journal."
        gloss="Every name on this page is on the record because of that sentence." />
      <Sources ids={[vote.sourceId]} />
    </div>
  );
}
