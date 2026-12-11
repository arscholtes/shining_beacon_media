import type { Position } from "../lib/db/foryou.ts";
import type { BillEntry, VoteEntry } from "../lib/db/home.ts";
import { optionTone } from "../lib/tone.ts";
import { articleLabel, type Draft } from "../lib/writers.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const dated = (date: string | null) => (date ? DATE.format(new Date(date)) : null);
const STEPS = 5;

/** One roll call from the record: the question, the source's own result, the count, and how any named members voted. */
export function VoteCard({ vote, positions = [] }: { vote: VoteEntry; positions?: Position[] }) {
  const counted = vote.yea !== null && vote.nay !== null;
  const total = (vote.yea ?? 0) + (vote.nay ?? 0) + (vote.notVoting ?? 0);
  return (
    <article className="entry">
      <span className="eyebrow blue">Roll call · {vote.chamber}</span>
      <h3><a href={`/votes/${vote.id}`}>{vote.question}</a></h3>
      {vote.bill && <p className="small"><a href={`/bills/${vote.bill.id}`}>{vote.bill.identifier}</a> {vote.bill.title}</p>}
      <p className="result">{vote.result}</p>
      {counted && total > 0 && (
        <>
          <div className="votebar" role="img" aria-label={`Yea ${vote.yea}, nay ${vote.nay}, not voting ${vote.notVoting ?? 0}`}>
            <div className="yea" style={{ flexGrow: vote.yea! }} />
            <div className="nay" style={{ flexGrow: vote.nay! }} />
            <div className="nv" style={{ flexGrow: vote.notVoting ?? 0 }} />
          </div>
          <p className="tally mono"><span className="yea-text">Yea {vote.yea}</span><span className="nay-text">Nay {vote.nay}</span><span>Not voting {vote.notVoting ?? 0}</span></p>
        </>
      )}
      {positions.length > 0 && (
        <ul className="positions">
          {positions.map((p) => (
            <li key={p.personId}><a href={`/members/${p.personId}`}>{p.name}</a><span className={`option ${optionTone(p.option)}`}>{p.option}</span></li>
          ))}
        </ul>
      )}
      <p className="entry-foot small">
        <span>{dated(vote.date)}</span>
        {vote.url && <a href={vote.url} rel="noreferrer">Source</a>}
      </p>
    </article>
  );
}

/** One bill from the record: what happened to it, who introduced it, and how far it has got. */
export function BillCard({ bill }: { bill: BillEntry }) {
  return (
    <article className="entry">
      <span className="eyebrow blue">Bill · {bill.event === "became_law" ? "Became law" : "Introduced"}</span>
      <h3><a href={`/bills/${bill.id}`}><span className="mono">{bill.identifier}</span> {bill.title}</a></h3>
      {bill.sponsor && <p className="small">Introduced by {bill.sponsor}</p>}
      <div className="steps" role="img" aria-label={`Step ${bill.step} of ${STEPS}: ${bill.stepName}`}>
        {Array.from({ length: STEPS }, (_, i) => <span key={i} className={i < bill.step ? "done" : ""} />)}
      </div>
      <p className="result">{bill.stepName}</p>
      <p className="entry-foot small"><span>{dated(bill.date)}</span></p>
    </article>
  );
}

/** One article by a writer agent: its headline, its one-line summary, and the label saying an AI drafted it. A published
 * article has an id and a published date, and its headline links to its page; a draft has neither. */
export function ArticleCard({ article }: {
  article: Pick<Draft, "writer" | "headline" | "summary"> & { editor: string | null; id?: string; published?: string };
}) {
  return (
    <article className="entry">
      <span className="eyebrow blue">Article</span>
      <h3>{article.id ? <a href={`/articles/${article.id}`}>{article.headline}</a> : article.headline}</h3>
      <p className="small">{article.summary}</p>
      <p className="entry-foot small">
        <span>{article.published && <><span className="mono">{dated(article.published)}</span> · </>}{articleLabel(article.writer, article.editor)}</span>
      </p>
    </article>
  );
}
