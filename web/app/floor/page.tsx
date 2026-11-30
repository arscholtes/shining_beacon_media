import { notFound } from "next/navigation";
import { VoteCard } from "../../components/EntryCard.tsx";
import { Epigraph } from "../../components/Epigraph.tsx";
import { SeatMap, type LegendItem, type MapSeat, type Readout } from "../../components/SeatMap.tsx";
import { Sources } from "../../components/Sources.tsx";
import { congressName } from "../../lib/bill.ts";
import { chamberCommittees } from "../../lib/db/committee.ts";
import { latestVote, seatedMembers, trackedBills, weekOnTheFloor } from "../../lib/db/floor.ts";
import { latestVotes, nextCongress } from "../../lib/db/home.ts";
import { chamberShape, hemicycle, stateOrder } from "../../lib/floor.ts";
import { voteTone } from "../../lib/member.ts";
import { committeeHref } from "../../lib/routes.ts";
import { partyRing } from "../../lib/tone.ts";
import { easternToday } from "../../lib/dates.ts";

const CHAMBERS = [
  { id: "us-house", level: "congress", label: "House", full: "U.S. House", source: "congress-legislators" },
  { id: "us-senate", level: "congress", label: "Senate", full: "U.S. Senate", source: "congress-legislators" },
  { id: "in-lower", level: "Indiana", label: "House", full: "Indiana House", source: "openstates" },
  { id: "in-upper", level: "Indiana", label: "Senate", full: "Indiana Senate", source: "openstates" },
] as const;
const MODES = [["party", "Party"], ["vote", "Latest vote"], ["said", "Said vs. voted"]] as const;
const VIEWS = [["map", "Map"], ["list", "List"]] as const;
const PARTY_LEGEND = [["dem", "Democrat"], ["other", "Independent or other party"], ["rep", "Republican"]] as const;
const SHORT: Record<string, string> = { dem: "D", other: "other", rep: "R" };
const VOTE_LEGEND = [["yea", "Yea"], ["nay", "Nay"], ["nv", "Not voting, present or paired"], ["answer", "Another answer"], ["none", "No answer on record"]] as const;
const STEPS = 5;
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const dated = (d: string | null) => (d ? DATE.format(new Date(d)) : "—");

type Search = { chamber?: string; mode?: string; view?: string; q?: string };

/** The Floor, built to the Legislature design board: the seat map of each chamber, the latest roll calls, the House's list
 * for the week, and the bill tracker. */
export default async function FloorPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const chamber = CHAMBERS.find((c) => c.id === (params.chamber ?? "us-house"));
  const mode = MODES.find(([m]) => m === (params.mode ?? "party"))?.[0];
  const view = VIEWS.find(([v]) => v === (params.view ?? "map"))?.[0];
  if (!chamber || !mode || !view) notFound();
  const search = params.q?.trim() || null;
  const today = easternToday();
  const next = await nextCongress(today);
  if (!next) throw new Error("public_record.congress holds no Congress that begins after today, so the current one is unknown");
  const congress = next.number - 1;

  const [members, latest, week, bills, recent, committees] = await Promise.all([
    seatedMembers(chamber.id, today), latestVote(chamber.id), weekOnTheFloor(today),
    trackedBills({ congress, search, limit: 25 }), latestVotes(4), chamberCommittees(chamber.id),
  ]);

  const ordered = stateOrder(members);
  const shape = chamberShape(ordered.length);
  const places = hemicycle(ordered.length, shape.rows, shape.seat);
  const keyOf = (personId: string, party: string | null): string => {
    if (mode === "party") return partyRing(party);
    if (mode === "said") return "none";
    const answer = latest?.answers[personId];
    if (!answer) return "none";
    const tone = voteTone(answer);
    return tone === "other" ? "answer" : tone;
  };
  const seats: MapSeat[] = ordered.map((m, i) => ({
    personId: m.personId, name: m.name, party: m.party, place: m.place, initials: m.state,
    key: keyOf(m.personId, m.party), answer: latest?.answers[m.personId] ?? null,
    left: (places[i]!.x / 960) * 100, top: (places[i]!.y / 520) * 100,
  }));
  const tally = (key: string) => seats.filter((s) => s.key === key).length;
  const legend: LegendItem[] = mode === "party" ? PARTY_LEGEND.map(([key, label]) => ({ key, label, count: tally(key) }))
    : mode === "vote" ? VOTE_LEGEND.map(([key, label]) => ({ key, label, count: tally(key) })).filter((l) => l.count > 0)
    : [{ key: "none", label: "No stated positions on record yet", count: seats.length }];
  const level = chamber.level === "congress" ? congressName(congress) : chamber.level;
  const idle: Readout = mode === "party"
    ? { kicker: `${chamber.full} · ${level}`.toUpperCase(), big: legend.map((l) => `${l.count} ${SHORT[l.key]}`).join(" · "), small: `${ordered.length} members hold a seat today` }
    : mode === "vote" && latest
      ? { kicker: `LATEST ROLL CALL · ${dated(latest.date).toUpperCase()}`, big: latest.result ?? "Result not in our source", small: latest.question ?? "" }
      : mode === "vote" ? { kicker: chamber.full.toUpperCase(), big: "No roll call on record", small: "We hold no roll calls for this chamber yet" }
      : { kicker: "SAID VS. VOTED", big: "Nothing on record yet", small: "Each stated position needs a source and a named editor" };
  const href = (change: Partial<Search>) => {
    const next = { chamber: chamber.id, mode, view, ...change };
    const query = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !(k === "chamber" && v === "us-house") && !(k === "mode" && v === "party") && !(k === "view" && v === "map")) as [string, string][]);
    return `/floor${query.size ? `?${query}` : ""}`;
  };

  return (
    <div className="wide floor">
      <section aria-labelledby="nav-h" className="floor-top">
        <div className="floor-intro">
          <span className="eyebrow blue">Article I · The legislative branch</span>
          <h1 id="nav-h">Every seat. Every vote.</h1>
          <p className="lead">Pick a chamber, then choose any seat to open that member: their votes, their words, and everything we hold about them.</p>
        </div>
        <nav aria-label="Choose a chamber" className="chamber-tabs">
          {CHAMBERS.map((c) => (
            <a key={c.id} href={href({ chamber: c.id })} aria-current={c.id === chamber.id ? "page" : undefined}>
              <span className="mono">{(c.level === "congress" ? congressName(congress) : c.level).toUpperCase()}</span>{c.label}
            </a>
          ))}
        </nav>
        <div className="map-switches">
          <div><span className="eyebrow">View</span>{VIEWS.map(([v, label]) => <a key={v} href={href({ view: v })} aria-current={v === view ? "true" : undefined}>{label}</a>)}</div>
          <div><span className="eyebrow">Colour seats by</span>{MODES.map(([m, label]) => <a key={m} href={href({ mode: m })} aria-current={m === mode ? "true" : undefined}>{label}</a>)}</div>
        </div>
        {mode === "vote" && latest && (
          <p className="small">Seats show each member’s answer on <a href={`/votes/${latest.id}`}>{latest.question ?? "the latest roll call"}</a>
            {latest.bill && <> on <a href={`/bills/${latest.bill.id}`}>{latest.bill.identifier}</a></>}, {dated(latest.date)}.</p>
        )}
        {mode === "said" && <p className="small">No stated positions are on record yet, so no seat is marked. Each one needs a public source, our saved copy of it, and a named editor’s approval.</p>}
        {ordered.length === 0
          ? <p className="small">We hold no one seated in the {chamber.full} today.</p>
          : <SeatMap title={`${chamber.full} · ${level}`} seats={seats} size={(shape.seat / 960) * 100} legendTitle={mode === "party" ? "Party" : mode === "vote" ? "Answer" : "Said vs. voted"}
              legend={legend} idle={idle} view={view} detail={mode === "vote" ? "answer" : "party"} />}
        <p className="small source-line">Who holds each seat comes from {chamber.source === "openstates" ? "Open States" : "the congress-legislators project"}; party is the party of their current term.</p>
      </section>

      <section aria-labelledby="votes-h" id="votes" className="member-section">
        <div className="section-head"><h2 id="votes-h">Latest roll calls</h2></div>
        <div className="entries">{recent.map((v) => <VoteCard key={v.id} vote={v} />)}</div>
      </section>

      <section aria-labelledby="com-h" id="committees" className="member-section">
        <div className="section-head"><h2 id="com-h">{chamber.full} committees</h2><span className="mono small">{committees.length} COMMITTEES</span></div>
        {committees.length > 0 ? (
          <ul className="week-list">
            {committees.map((c) => (
              <li key={c.id}>
                <a href={committeeHref(c.id)}>{c.name}</a>
                <span className="small">{c.members} member{c.members === 1 ? "" : "s"}{c.subcommittees > 0 && ` · ${c.subcommittees} subcommittee${c.subcommittees === 1 ? "" : "s"}`}</span>
              </li>
            ))}
          </ul>
        ) : <p className="small">We hold no committees for the {chamber.full}.</p>}
        <p className="small source-line">Committees and their members as {chamber.source === "openstates" ? "Open States" : "the congress-legislators project"} lists them.</p>
      </section>

      <section aria-labelledby="week-h" className="member-section">
        <div className="section-head"><h2 id="week-h">On the House floor</h2>{week && <span className="mono small">WEEK OF {dated(week.week).toUpperCase()}</span>}</div>
        {week && week.items.length > 0 ? (
          <ul className="week-list">
            {week.items.map((item, i) => (
              <li key={i}>
                <span className="eyebrow">{item.category?.replace(/^Items that may be considered /, "") ?? ""}</span>
                <span>{item.billId ? <a href={`/bills/${item.billId}`}>{item.legisNum}</a> : <span className="mono">{item.legisNum}</span>} {item.title}</span>
              </li>
            ))}
          </ul>
        ) : <p className="small">The House has published no list for this week.</p>}
        <p className="small source-line">The House Majority Leader’s weekly list, as published; items it took off are left out.</p>
      </section>

      <section aria-labelledby="trk-h" id="bills" className="member-section">
        <div className="section-head tracker-head">
          <div><h2 id="trk-h">Bill tracker</h2><p className="small">Where each bill of the {congressName(congress)} stands, from introduction to signature, most recently acted on first.</p></div>
          <form action="/floor#bills" className="find">
            {chamber.id !== "us-house" && <input type="hidden" name="chamber" value={chamber.id} />}
            <label htmlFor="billsearch" className="eyebrow">Search bills</label>
            <input id="billsearch" name="q" type="search" placeholder="Bill number or title" defaultValue={search ?? ""} />
          </form>
        </div>
        {bills.length > 0 ? (
          <div className="table-wrap">
            <table className="record tracker">
              <thead><tr><th scope="col">Bill</th><th scope="col">Title</th><th scope="col">Stage</th><th scope="col">Latest action</th></tr></thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id}>
                    <td className="mono"><a href={`/bills/${b.id}`}>{b.identifier}</a></td>
                    <td>{b.title}</td>
                    <td>
                      <div className="pips" role="img" aria-label={`Step ${b.step} of ${STEPS}: ${b.stepName}`}>
                        {Array.from({ length: STEPS }, (_, i) => <span key={i} className={i < b.step ? "on" : ""} />)}
                        <span className="small">{b.stepName}</span>
                      </div>
                    </td>
                    <td className="small">{b.statusText ?? "—"}<br /><span className="mono">{dated(b.lastAction)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="small">No bill of the {congressName(congress)} matches “{search}”.</p>}
        <p className="small source-line">Our rule · five steps, read from the action codes in each bill’s history. The latest action is the source’s own words.</p>
      </section>

      <Epigraph cite="U.S. Constitution · Article I, Section 1"
        text="All legislative Powers herein granted shall be vested in a Congress of the United States, which shall consist of a Senate and House of Representatives."
        gloss="Every seat on this map is one share of that power." />
      <Sources ids={[chamber.source, "house-floor-week", "govinfo-billstatus", ...recent.map((v) => v.sourceId)]} />
    </div>
  );
}
