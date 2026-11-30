import { notFound } from "next/navigation";
import { Epigraph } from "../../../components/Epigraph.tsx";
import { Sources } from "../../../components/Sources.tsx";
import { memberNumbers, memberProfile, type RecordFilter, votingRecord } from "../../../lib/db/member.ts";
import { flagOf, initials, memberIdFrom, resultText, serviceLine, voteTone } from "../../../lib/member.ts";
import { committeeHref } from "../../../lib/routes.ts";

const FILTERS: [RecordFilter, string][] = [["all", "All votes"], ["flip", "Said ≠ voted"], ["broke", "Broke with party"]];
const PAGE_SIZE = 50;
// Party colours appear only on the avatar ring, never on a vote.
const RING: Record<string, string> = { Democrat: "dem", Democratic: "dem", D: "dem", Republican: "rep", R: "rep", Independent: "ind", I: "ind" };
const PORTRAIT_SOURCE: Record<string, string> = { "unitedstates-images": "official photo via unitedstates/images", "wikimedia-commons": "Wikimedia Commons" };
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

const ordinal = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const percent = (n: number | null) => (n === null ? "—" : `${n}%`);
const recordHref = (id: string, filter: RecordFilter, page = 1) =>
  `/members/${id}?${new URLSearchParams({ ...(filter === "all" ? {} : { f: filter }), ...(page > 1 ? { page: String(page) } : {}) })}#record`;

/** A member's page: who they are, four numbers from the record, and every roll call they appear on. Built to the Profile artboard. */
export default async function MemberPage({ params, searchParams }: {
  params: Promise<{ id: string[] }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const id = memberIdFrom((await params).id);
  const query = await searchParams;
  const filter = FILTERS.find(([f]) => f === query.f)?.[0] ?? "all";
  const page = Math.max(1, Number(query.page) || 1);
  const profile = await memberProfile(id);
  if (!profile) notFound();
  const [numbers, record] = await Promise.all([memberNumbers(id), votingRecord(id, { filter, page, limit: PAGE_SIZE })]);

  return (
    <div className="wide member">
      <section className="member-hero" aria-labelledby="p-name">
        {profile.portrait
          // Linked from its source, never copied; no referrer, so the host does not learn which page the reader is on.
          ? <div className={`avatar ${RING[profile.party ?? ""] ?? ""}`}><img src={profile.portrait.url} alt={`Portrait of ${profile.name}`} referrerPolicy="no-referrer" loading="lazy" /></div>
          : <div className={`avatar ${RING[profile.party ?? ""] ?? ""}`} aria-hidden="true">{initials(profile.name)}</div>}
        <div className="member-id">
          <nav aria-label="Breadcrumb" className="small"><a href="/floor">The Floor</a>{profile.chamber && <> / {profile.chamber}</>}</nav>
          <h1 id="p-name">{profile.name}</h1>
          <p className="service">{serviceLine(profile)}</p>
          {profile.portrait && (
            <p className="small credit">
              Portrait: {profile.portrait.author && <>{profile.portrait.author} · </>}
              {profile.portrait.licenseUrl ? <a href={profile.portrait.licenseUrl}>{profile.portrait.license}</a> : profile.portrait.license}
              {" · "}<a href={profile.portrait.pageUrl}>{PORTRAIT_SOURCE[profile.portrait.sourceId] ?? profile.portrait.sourceId}</a>
            </p>
          )}
          {profile.committees.length > 0 && (
            <ul className="chips" aria-label="Committees">
              {profile.committees.map((c) => <li key={c.id}><a href={committeeHref(c.id)}>{c.name}</a></li>)}
            </ul>
          )}
        </div>
      </section>

      <section aria-label="Key numbers" className="tiles">
        <div className="tile"><span className="figure">{percent(numbers.votedPercent)}</span>
          <span className="small">of roll calls voted on{numbers.congress && <>, {ordinal(numbers.congress)} Congress</>}</span></div>
        <div className="tile"><span className="figure">{percent(numbers.withPartyPercent)}</span>
          <span className="small">votes with their party’s majority{numbers.withPartyPercent === null && " · no party side to compare"}</span></div>
        <div className="tile warn"><span className="figure">{numbers.againstStated}</span>
          <span className="small">times they voted against a stated position on record</span></div>
        <div className="tile"><span className="figure">{numbers.billsSponsored}</span>
          <span className="small">bills sponsored since 2003 · {numbers.becameLaw} became law</span></div>
        <p className="small source-line">Our rule · counted from the roll calls and bills in the record</p>
      </section>

      <section aria-labelledby="rec-h" id="record" className="member-section">
        <div className="section-head">
          <h2 id="rec-h">Voting record</h2>
          <nav aria-label="Filter votes" className="filters">
            {FILTERS.map(([f, label]) => (
              <a key={f} href={recordHref(id, f)} aria-current={f === filter ? "true" : undefined}>{label}</a>
            ))}
          </nav>
        </div>
        {record.rows.length === 0 ? (
          <p className="small">{filter === "flip" ? "No stated positions are on record to compare with their votes yet." : "No roll calls here."}</p>
        ) : (
          <div className="table-wrap">
            <table className="record">
              <thead><tr><th scope="col">Date</th><th scope="col">Question</th><th scope="col">Their vote</th><th scope="col">Result</th><th scope="col">Flags</th></tr></thead>
              <tbody>
                {record.rows.map((r) => (
                  <tr key={r.voteId}>
                    <td className="mono">{r.date ? DATE.format(new Date(r.date)) : "—"}</td>
                    <td><a href={`/votes/${r.voteId}`} className="question">
                      {r.bill && <span className="mono">{r.bill.identifier}</span>}<span>{r.question ?? "Roll call"}</span></a></td>
                    <td><span className={`vote ${voteTone(r.option)}`}>{r.option}</span></td>
                    <td className={r.result ? "" : "faint"}>{resultText(r.result)}</td>
                    <td className={`flag ${r.saidNotVoted ? "said" : r.brokeWithParty ? "broke" : ""}`}>{flagOf(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="pager">
          {page > 1 && <a className="more" href={recordHref(id, filter, page - 1)}>Newer votes</a>}
          {record.hasMore && <a className="more" href={recordHref(id, filter, page + 1)}>Older votes</a>}
        </p>
        <Sources ids={["congress-legislators", ...new Set(record.rows.map((r) => r.sourceId))]} />
      </section>

      <section aria-labelledby="st-h" className="member-section">
        <div className="section-head"><h2 id="st-h">Stances over time</h2></div>
        <p className="small">No stated positions are on record for {profile.name} yet. Each one needs a public source, our saved copy of it, and a named editor’s approval.</p>
      </section>

      <section aria-labelledby="flip-h" className="member-section">
        <div className="section-head said"><h2 id="flip-h">When they said one thing and voted another</h2></div>
        <p className="small">None on record. A vote is shown here only when all six conditions in our standards hold.</p>
      </section>

      <section aria-labelledby="cov-h" className="member-section">
        <div className="section-head"><h2 id="cov-h">Our coverage</h2></div>
        <p className="small">We have not covered {profile.name} yet.</p>
      </section>

      <Epigraph cite="U.S. Constitution · Article I, Section 6"
        text="…for any Speech or Debate in either House, they shall not be questioned in any other Place."
        gloss="Members answer for their words and votes to their voters. This page puts both side by side." />
    </div>
  );
}
