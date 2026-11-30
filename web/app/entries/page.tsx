import { BillCard, VoteCard } from "../../components/EntryCard.tsx";
import { ENTRY_TYPES } from "../../lib/about.ts";
import { latestBills, latestVotes } from "../../lib/db/home.ts";
import styles from "../about/about.module.css";

/** Entry types, built to the EntryTypes design board: the nine kinds of card the site shows, the built ones drawn from
 * the latest real entry. */
export default async function EntriesPage() {
  const [votes, bills] = await Promise.all([latestVotes(1), latestBills(1)]);
  const example = (kind: string) => {
    if (kind === "vote" && votes[0]) return <VoteCard vote={votes[0]} />;
    if (kind === "bill" && bills[0]) return <BillCard bill={bills[0]} />;
    return <div className={styles.placeholder}>This card is designed and not built yet.</div>;
  };
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Entry types</span>
        <h1>Nine kinds of entry, one timeline</h1>
        <p className="lead">Everything tied to a member lands in their record as one of these cards, each with the same frame: what kind it is, its date, and one thing to do.</p>
      </header>
      <section aria-label="Entry types" className={styles.types}>
        {ENTRY_TYPES.map((t) => (
          <div key={t.kind} className={styles.type}><strong>{t.label}</strong><span>{t.text}</span>{example(t.kind)}</div>
        ))}
      </section>
    </div>
  );
}
