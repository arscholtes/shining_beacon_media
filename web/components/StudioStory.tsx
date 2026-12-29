"use client";
import type { Strip } from "../lib/backstage.ts";
import { DAY, Fact, speaker } from "./BackstageStrip.tsx";
import styles from "./StudioStory.module.css";
import { playSkits } from "./useStage.ts";

const heading = (s: Strip) => [DAY.format(new Date(s.date)), s.clock].filter(Boolean).join(" · ");

/** A strip's lines as text: who says each, and stage directions under nobody's name. */
function Dialogue({ strip }: { strip: Strip }) {
  return (
    <dl className={styles.dialogue}>
      {strip.lines.map((l, i) => <div key={i}>{l.does ? <><dt /><dd className={styles.action}>{l.does}</dd></> : <><dt>{speaker(l.who)}</dt><dd>{l.says}</dd></>}</div>)}
    </dl>
  );
}

function Facts({ strip }: { strip: Strip }) {
  return <ul className={styles.facts}>{strip.facts.map((f, i) => <li key={i}><Fact fact={f} /></li>)}</ul>;
}

function Play({ strip }: { strip: Strip }) {
  return <button type="button" className={styles.play} aria-label={`Play it: ${heading(strip)}`} onClick={() => playSkits([strip])}>Play it</button>;
}

/**
 * The story in a show's studio: what has happened so far, what is real in the newest strip, and every strip's dialogue, the
 * newest open and the earlier ones folded. It is the skits for anyone who cannot see them played.
 * @param strips [Strip[]] every strip set in this studio up to today, newest first
 * @param soFar [string | null] the words on what has happened before this week, once someone has written them
 */
export function StudioStory({ strips, soFar }: { strips: Strip[]; soFar: string | null }) {
  const [newest, ...earlier] = strips;
  if (!newest) return null;
  return (
    <section id="story" aria-labelledby="story-h">
      <div className="section-head"><div><span className="eyebrow">Backstage · Season 1: The New Congress</span><h2 id="story-h">The story in this studio</h2></div><a href="/backstage" className="more">All of Backstage</a></div>
      <div className={styles.story}>
        <div className={styles.side}>
          {soFar && <div className={styles.card}><h3>So far</h3><p>{soFar}</p></div>}
          <div className={styles.card}>
            {newest.facts.length > 0 && <><h3>What’s real in it</h3><Facts strip={newest} /></>}
            <p className="small">The crew are made-up characters. An AI writer drafts each strip, and a person approves it before it posts.</p>
          </div>
        </div>
        <div className={styles.strips}>
          <article className={styles.card}>
            <header><h3>{heading(newest)}</h3><Play strip={newest} /></header>
            <Dialogue strip={newest} />
          </article>
          {earlier.map((s) => (
            <details key={s.date} className={styles.card}>
              <summary>{heading(s)}</summary>
              <Play strip={s} />
              <Dialogue strip={s} />
              {s.facts.length > 0 && <><h3>What’s real in it</h3><Facts strip={s} /></>}
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
