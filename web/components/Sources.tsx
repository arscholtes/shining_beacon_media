import { sourcesOf } from "../lib/db/home.ts";

/** Names the sources a page read. */
export async function Sources({ ids }: { ids: (string | null)[] }) {
  const sources = await sourcesOf(ids);
  if (!sources.length) return null;
  return (
    <section className="sources" aria-label="Sources">
      <span className="eyebrow blue">Sources for this page</span>
      <ul>
        {sources.map((s) => <li key={s.id}>{s.url ? <a href={s.url} rel="noreferrer">{s.name}</a> : s.name}</li>)}
      </ul>
    </section>
  );
}
