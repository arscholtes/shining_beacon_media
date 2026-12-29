import type { TopicFact } from "../lib/db/topic.ts";
import { factWhen } from "../lib/topic.ts";
import styles from "./TopicFacts.module.css";

/** What is known about a topic, in the order it happened, each with who says so; then what is not known. */
export function TopicFacts({ facts }: { facts: TopicFact[] }) {
  return (
    <ol className={styles.facts}>
      {facts.map((f) => (
        <li key={f.id}>
          <span className={styles.when}>{factWhen(f) ?? "Not known"}</span>
          <span>{f.says}{f.source && <span className={styles.who}><a href={f.source} rel="noreferrer">{f.saidBy}</a></span>}</span>
        </li>
      ))}
    </ol>
  );
}
