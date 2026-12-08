import { notFound } from "next/navigation";
import { Sources } from "../../../components/Sources.tsx";
import { congressName } from "../../../lib/bill.ts";
import { congressMembers, congressPage, congressRollCalls, wikiEntry } from "../../../lib/db/wiki.ts";
import { congressSlug, paragraphs, readSlug } from "../../../lib/wiki.ts";
import styles from "../wiki.module.css";
import { easternToday } from "../../../lib/dates.ts";
import { pageNumber } from "../../../lib/routes.ts";

const PAGE = 50;
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** A wiki page, built from the WikiArticle design board: a Congress, from the record, or an entry an editor has reviewed. */
export default async function WikiEntryPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const slug = readSlug((await params).slug);
  if (slug.kind === "entry") return <Entry id={slug.id} />;
  const page = pageNumber((await searchParams).page);
  return <Congress number={slug.number} page={page} />;
}

/** A Congress's page: its dates, what the record holds for it, its members and its roll calls a page at a time. */
async function Congress({ number, page }: { number: number; page: number }) {
  const congress = await congressPage(number);
  if (!congress) notFound();
  const [members, rolls] = await Promise.all([congressMembers(number), congressRollCalls(number, { page, limit: PAGE })]);
  const total = congress.houseRollCalls + congress.senateRollCalls;
  const chambers = [...new Set(members.map((m) => m.chamber))].map((name) => ({ name, members: members.filter((m) => m.chamber === name) }));

  return (
    <div className={`wide ${styles.page}`}>
      <section aria-labelledby="c-h" className={styles.masthead}>
        <nav aria-label="Breadcrumb" className="small crumbs"><a href="/wiki">Wiki</a> / Congresses</nav>
        <h1 id="c-h">The {congressName(number)}</h1>
        <p>{DATE.format(new Date(congress.startDate))} to {DATE.format(new Date(congress.endDate))}</p>
      </section>
      <section aria-label="What the record holds" className={styles.figures}>
        {[[congress.house, "House members"], [congress.senate, "Senators"], [congress.bills, "bills held"], [congress.houseRollCalls, "House roll calls"],
          [congress.senateRollCalls, "Senate roll calls"]].map(([n, label]) => (
          <div key={label} className={styles.figure}><strong>{Number(n).toLocaleString("en-US")}</strong><span>{label}</span></div>
        ))}
      </section>
      <p className="small">Bills are held from the 108th Congress (2003) on; roll calls and members go back to the First.</p>

      {chambers.map((c) => c.members.length > 0 && (
        <section key={c.name} aria-label={c.name} className="member-section">
          <div className="section-head"><h2>{c.name}</h2><span className="mono small">{c.members.length} MEMBERS</span></div>
          <div className={styles.members}>
            {c.members.map((m) => <a key={m.personId} href={`/members/${m.personId}`}>{m.name} <span>{[m.party, m.place].filter(Boolean).join(", ")}</span></a>)}
          </div>
        </section>
      ))}

      <section aria-labelledby="rc-h" className="member-section">
        <div className="section-head"><h2 id="rc-h">Roll calls, in the order taken</h2><span className="mono small">{total.toLocaleString("en-US")} IN ALL</span></div>
        {rolls.length > 0 ? (
          <ol className={styles.rolls}>
            {rolls.map((v) => (
              <li key={v.id}><span className="mono">{v.date ? DATE.format(new Date(v.date)) : "—"}</span>
                <span><a href={`/votes/${v.id}`}>{v.question ?? "Roll call"}</a> · {v.chamber}{v.result && ` · ${v.result}`}</span></li>
            ))}
          </ol>
        ) : <p className="small">No roll call on this page.</p>}
        <nav aria-label="Pages of roll calls" className={styles.pager}>
          {page > 1 ? <a href={`/wiki/${congressSlug(number)}?page=${page - 1}#rc-h`}>← Earlier</a> : <span />}
          {page * PAGE < total && <a href={`/wiki/${congressSlug(number)}?page=${page + 1}#rc-h`}>Later →</a>}
        </nav>
      </section>

      <nav aria-label="Other Congresses" className={styles.pager}>
        {number > 1 ? <a href={`/wiki/${congressSlug(number - 1)}`}>← The {congressName(number - 1)}</a> : <span />}
        {congress.endDate <= easternToday() && <a href={`/wiki/${congressSlug(number + 1)}`}>The {congressName(number + 1)} →</a>}
      </nav>
      <Sources ids={["congress-legislators", "voteview", "house-clerk-votes", "senate-votes"]} />
    </div>
  );
}

/** A written entry, shown only once an editor has reviewed it, as plain paragraphs. */
async function Entry({ id }: { id: string }) {
  const entry = await wikiEntry(id);
  if (!entry) notFound();
  return (
    <div className={`wide ${styles.page}`}>
      <section className={styles.masthead}>
        <nav aria-label="Breadcrumb" className="small crumbs"><a href="/wiki">Wiki</a> / Entries</nav>
        <h1>{entry.title}</h1>
      </section>
      <article className={styles.article}>{paragraphs(entry.bodyMd).map((p, i) => <p key={i}>{p}</p>)}</article>
      <p className="small">Last reviewed by {entry.reviewedBy}{entry.lastReviewed && `, ${DATE.format(new Date(entry.lastReviewed))}`}.</p>
    </div>
  );
}
