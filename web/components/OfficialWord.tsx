import { Fragment } from "react";
import type { Official } from "../lib/db/topic.ts";
import { momentText } from "../lib/floor.ts";
import { factWhen } from "../lib/topic.ts";
import styles from "./TopicFacts.module.css";

const LATE = 60 * 60_000; // an office this far behind the newest answer has missed several checks

/** What U.S. government offices have published that names the topic, titles word for word, and when they were last asked. */
export function OfficialWord({ official: { notices, offices } }: { official: Official }) {
  const newest = Math.max(...offices.map((o) => o.answered ?? 0));
  const quiet = offices.filter((o) => o.answered === null || newest - o.answered > LATE);
  return (
    <>
      <p className={styles.fresh}>
        These are the government’s own words, not ours. {newest > 0 ? `Checked ${momentText(newest)}, every 15 minutes.` : "Not checked yet."}
        {newest > 0 && quiet.map((o) => (
          <Fragment key={o.name}>{` No answer from ${o.name} ${o.answered === null ? "yet" : `since ${momentText(o.answered)}`}. `}<a href={o.page} rel="noreferrer">{`Read ${o.name}’s own page`}</a></Fragment>
        ))}
      </p>
      {notices.length > 0 ? (
        <ol className={styles.facts}>
          {notices.map((n) => (
            <li key={n.url}>
              <span className={styles.when}>{factWhen(n)}</span>
              <span><a href={n.url} rel="noreferrer">{n.title}</a><span className={styles.who}>{n.office}</span></span>
            </li>
          ))}
        </ol>
      ) : newest > 0 && <p className={styles.fresh}>No notice names it yet.</p>}
    </>
  );
}
