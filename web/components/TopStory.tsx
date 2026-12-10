import type { ArticleEntry } from "../lib/db/article.ts";
import { articleLabel } from "../lib/writers.ts";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** The front page's lead, built to the Main board's top story: the newest published article under its label, or a
 * plain line saying none is published yet. It holds the page's one headline either way. */
export function TopStory({ article }: { article: ArticleEntry | null }) {
  if (!article) {
    return (
      <div className="top-story">
        <span className="eyebrow gold">Our reporting</span>
        <h1>No article is published yet</h1>
        <span className="dek">Each article is drafted from the public record and appears only once a named editor publishes it. The newest one leads this page.</span>
      </div>
    );
  }
  return (
    <a className="top-story" href={`/articles/${article.id}`}>
      <span className="eyebrow gold">Article</span>
      <h1>{article.headline}</h1>
      <span className="dek">{article.summary}</span>
      <span className="small"><span className="mono">{DATE.format(new Date(article.published))}</span> · {articleLabel(article.writer, article.editor)}</span>
    </a>
  );
}
