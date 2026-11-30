"use client";

import { useActionState } from "react";
import type { Legislator } from "../../lib/db/record.ts";
import { levelOf } from "../../lib/reps.ts";
import styles from "../search/tools.module.css";
import { findReps, type RepsAnswer } from "./actions.ts";

/** The address form for a reader who is not signed in, and the representatives it finds. Nothing is kept. */
export function RepFinder() {
  const [answer, find, pending] = useActionState<RepsAnswer, FormData>(findReps, null);
  return (
    <>
      <form action={find} className={styles.form}>
        <label htmlFor="r-address" className="eyebrow">Your address
          <input id="r-address" name="address" type="text" autoComplete="street-address" required placeholder="Street, city, state" />
        </label>
        <button type="submit" disabled={pending}>{pending ? "Looking…" : "Find them"}</button>
      </form>
      <p className="small">We use the address once to find your districts and don’t keep it.</p>
      {answer && "problem" in answer && (
        <p className="small" role="alert">{answer.problem === "unmatched" ? "The Census geocoder could not match that address. Try the full street address." : "The Census geocoder did not answer. Try again in a moment."}</p>
      )}
      {answer && "people" in answer && <Delegation people={answer.people} />}
    </>
  );
}

/** A reader's representatives, Congress first, each linked to their page. */
export function Delegation({ people }: { people: Legislator[] }) {
  const levels = [["congress", "In Congress"], ["statehouse", "In the statehouse"]] as const;
  return (
    <>
      {levels.map(([level, title]) => {
        const here = people.filter((p) => levelOf(p.bodyId) === level);
        return here.length > 0 && (
          <section key={level} aria-label={title} className="member-section">
            <div className="section-head"><h2>{title}</h2></div>
            <div className={styles.cards}>
              {here.map((p) => (
                <a key={`${p.id}-${p.bodyId}`} href={`/members/${p.id}`} className={styles.card}>
                  <span className="eyebrow">{p.office}{p.seated ? "" : " · elected, not yet sworn in"}</span><strong>{p.name}</strong>
                  {p.party && <span className="small">{p.party}</span>}
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
