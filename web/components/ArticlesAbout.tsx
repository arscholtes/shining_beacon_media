import { type About, articlesAbout } from "../lib/db/article.ts";
import { ArticleCard } from "./EntryCard.tsx";

/** The published articles about a bill, a roll call or a member, as cards. `none` is what the section says when there
 * are no articles; without it the section is left out. */
export async function ArticlesAbout({ kind, id, none }: { kind: About; id: string; none?: string }) {
  const articles = await articlesAbout(kind, id);
  if (articles.length === 0 && !none) return null;
  return (
    <section aria-labelledby="cov-h" className="member-section">
      <div className="section-head"><h2 id="cov-h">Our coverage</h2></div>
      {articles.length > 0
        ? <div className="entries">{articles.map((a) => <ArticleCard key={a.id} article={a} />)}</div>
        : <p className="small">{none}</p>}
    </section>
  );
}
