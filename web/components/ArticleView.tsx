import type { Article, Withdrawn } from "../lib/db/article.ts";
import { articleLabel } from "../lib/writers.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** A published article as a reader sees it: the article under its label, what the writer says each line rests on, and
 * the fact sheet it was published on, with a link to the source of every fact. */
export function ArticleView({ article }: { article: Article }) {
  const labels = new Map(article.sheet.facts.map((f) => [f.id, f.label]));
  return (
    <div className="wide">
      <header>
        <span className="eyebrow blue">Article</span>
        <h1>{article.headline}</h1>
        <p className="lead">{article.summary}</p>
        <p className="small"><span className="mono">{DATE.format(new Date(article.published))}</span> · {articleLabel(article.writer, article.editor)}</p>
      </header>

      <section aria-label="The article" className="member-section">
        {article.body.split(/\n\s*\n/).map((p, i) => <p key={i}>{p.trim()}</p>)}
      </section>

      <section aria-labelledby="rests-h" className="member-section">
        <div className="section-head"><h2 id="rests-h">What each line rests on</h2></div>
        <ul>
          {article.sources.map((s, i) => <li key={i}>“{s.says}” <span className="small">{labels.get(s.fact)}</span></li>)}
        </ul>
      </section>

      <section aria-labelledby="sheet-h" className="member-section">
        <div className="section-head"><h2 id="sheet-h">The fact sheet</h2></div>
        <p className="small">
          Everything the writer was given about <a href={`/votes/${article.sheet.story.id}`}>this roll call</a>, as the record stood
          when the article was published.
        </p>
        <div className="table-wrap">
          <table className="record">
            <tbody>
              {article.sheet.facts.map((f) => (
                <tr key={f.id}>
                  <td>{f.label}</td>
                  <td style={{ whiteSpace: "normal" }}>{String(f.value)} · <a href={f.source} rel="noreferrer">Source</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/** The page of a withdrawn article: that it was withdrawn, on what day and why, and none of its text. */
export function WithdrawnArticleView({ withdrawn }: { withdrawn: Withdrawn }) {
  return (
    <div className="wide">
      <header>
        <span className="eyebrow blue">Article</span>
        <h1>This article was withdrawn</h1>
        <p className="lead">{withdrawn.reason}</p>
        <p className="small">Withdrawn on <span className="mono">{DATE.format(new Date(withdrawn.withdrawn))}</span>.</p>
      </header>
    </div>
  );
}
