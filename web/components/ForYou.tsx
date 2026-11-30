import { billsBy, memberVotes, placesOf } from "../lib/db/foryou.ts";
import { followsOf } from "../lib/db/reader.ts";
import { peopleFor } from "../lib/db/record.ts";
import { partyRing } from "../lib/tone.ts";
import { BillCard, VoteCard } from "./EntryCard.tsx";
import { Epigraph } from "./Epigraph.tsx";
import { Sources } from "./Sources.tsx";
import { easternToday } from "../lib/dates.ts";

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** The signed-in front page: a reader's districts, the people who hold their seats, and what those people did. */
export async function ForYou({ userId, divisions }: { userId: string; divisions: string[] }) {
  const today = easternToday();
  const [places, members, followed] = await Promise.all([placesOf(divisions), peopleFor(divisions, today), followsOf(userId, "person")]);
  const people = [...new Set([...members.map((m) => m.id), ...followed])];
  const [votes, bills] = await Promise.all([memberVotes(people, 6), billsBy(people, 6)]);

  return (
    <div className="wide home">
      <header className="foryou-head">
        <div>
          <span className="eyebrow blue">Your briefing</span>
          <h1>Here’s what your government has been doing</h1>
        </div>
        <a href="/start?step=1" className="place-chip">
          {places.map((p) => <span key={p.id}>{p.name}</span>)}
          <span className="change">Change</span>
        </a>
      </header>

      <section aria-label="Your representatives" className="reps">
        {members.map((m) => (
          <a key={`${m.id}-${m.office}`} href={`/members/${m.id}`} className="rep">
            <span className="eyebrow blue">{m.office}{m.district ? ` · District ${m.district}` : ""}</span>
            <span className="who"><span className={`ring ${partyRing(m.party)}`} />{m.name}</span>
            {!m.seated && <span className="note">Elected · takes the seat {m.startDate ? DAY.format(new Date(m.startDate)) : "next term"}</span>}
          </a>
        ))}
      </section>

      <section>
        <div className="section-head">
          <div><span className="eyebrow blue">From the record</span><h2>How your members voted</h2>
            <p>The newest roll calls that your members, or anyone you follow, voted on.</p></div>
        </div>
        {votes.length ? (
          <div className="entries">{votes.map((v) => <VoteCard key={v.id} vote={v} positions={v.positions} />)}</div>
        ) : <p className="small">No roll call is recorded yet for your members.</p>}
      </section>

      <section>
        <div className="section-head">
          <div><span className="eyebrow blue">From the record</span><h2>Bills they introduced</h2></div>
        </div>
        {bills.length ? (
          <div className="entries">{bills.map((b) => <BillCard key={b.id} bill={b} />)}</div>
        ) : <p className="small">No bill is recorded yet for your members.</p>}
      </section>

      <Epigraph cite="U.S. Constitution · The Preamble" text="We the People of the United States, in Order to form a more perfect Union…" gloss="It opens with you. So does this page." />
      <Sources ids={[...votes, ...bills].map((row) => row.sourceId)} />
    </div>
  );
}
