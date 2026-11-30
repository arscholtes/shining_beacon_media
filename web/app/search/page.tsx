import { search } from "../../lib/db/search.ts";
import { committeeHref } from "../../lib/routes.ts";
import { congressName } from "../../lib/bill.ts";
import styles from "./tools.module.css";

const LIMIT = 20;

/** Search, built to the Search design board: members, bills and committees matching the words, a bill whose number
 * matches first. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const text = (await searchParams).q?.trim() ?? "";
  const found = text ? await search(text, LIMIT) : null;
  const total = found ? found.members.length + found.bills.length + found.committees.length : 0;
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Search</span>
        <h1>Find a member, a bill or a committee</h1>
        <form action="/search" className={styles.form} role="search">
          <label htmlFor="q" className="eyebrow">Search Shining Beacon
            <input id="q" name="q" type="search" defaultValue={text} placeholder="A name, a bill number like H.R. 1, or words from a title" />
          </label>
          <button type="submit">Search</button>
        </form>
      </header>
      {found && total === 0 && <p className="small">Nothing in the record matches “{text}”.</p>}
      {found && found.members.length > 0 && (
        <section aria-labelledby="m-h" className="member-section">
          <div className="section-head"><h2 id="m-h">Members</h2><span className="mono small">{found.members.length}{found.members.length === LIMIT ? "+" : ""}</span></div>
          <ul className={styles.results}>{found.members.map((m) => <li key={m.id}><a href={`/members/${m.id}`}>{m.name}</a><span className="small">{m.office}</span></li>)}</ul>
        </section>
      )}
      {found && found.bills.length > 0 && (
        <section aria-labelledby="b-h" className="member-section">
          <div className="section-head"><h2 id="b-h">Bills</h2><span className="mono small">{found.bills.length}{found.bills.length === LIMIT ? "+" : ""}</span></div>
          <ul className={styles.results}>{found.bills.map((b) => (
            <li key={b.id}><a href={`/bills/${b.id}`} className="mono">{b.identifier}</a><span>{b.title}</span><span className="small">{congressName(Number(b.congress))}</span></li>
          ))}</ul>
        </section>
      )}
      {found && found.committees.length > 0 && (
        <section aria-labelledby="c-h" className="member-section">
          <div className="section-head"><h2 id="c-h">Committees</h2><span className="mono small">{found.committees.length}{found.committees.length === LIMIT ? "+" : ""}</span></div>
          <ul className={styles.results}>{found.committees.map((c) => <li key={c.id}><a href={committeeHref(c.id)}>{c.name}</a></li>)}</ul>
        </section>
      )}
    </div>
  );
}
