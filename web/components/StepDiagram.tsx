"use client";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { twoThirds } from "../lib/explainers.ts";
import { chamberShape, hemicycle } from "../lib/floor.ts";
import type { Diagram } from "../lib/sample/explainers.ts";
import { whenInView } from "./PlayInView.tsx";
import styles from "./StepDiagram.module.css";

const DWELL_MS = 3200;

type Drawn = { at: number };

/** The House, the Senate and the President in a line, then the three ways a bill can end. */
function BillDrawing({ at }: Drawn) {
  const ends = [["Signed", "Law", 60], ["Unsigned", "Law, or not", 170], ["Returned", "Veto", 280]] as const;
  return (
    <svg viewBox="0 0 960 340" aria-hidden="true" className={styles.drawing}>
      {["House", "Senate", "President"].map((name, i) => (
        <g key={name} data-on={at >= i + 1}>
          {i > 0 && <line className={styles.way} pathLength="1" x1={i * 235 - 76} y1="170" x2={i * 235 + 24} y2="170" />}
          <rect className={styles.stop} x={i * 235 + 26} y="125" width="132" height="90" rx="16" />
          <text x={i * 235 + 92} y="179">{name}</text>
        </g>
      ))}
      {ends.map(([how, what, y]) => (
        <g key={how} data-on={at >= 4}>
          <path className={styles.way} pathLength="1" d={`M630 170 C 680 170, 680 ${y}, 724 ${y}`} />
          <rect className={styles.end} data-end={what === "Veto" ? "veto" : "law"} x="726" y={y - 46} width="208" height="92" rx="16" />
          <text x="830" y={y - 6}>{how}</text><text x="830" y={y + 28} className={styles.small}>{what}</text>
        </g>
      ))}
    </svg>
  );
}

const CHAMBERS = [{ id: "house", name: "House", seats: 435, x: 0, step: 2 }, { id: "senate", name: "Senate", seats: 100, x: 490, step: 3 }].map((c) => {
  const { rows, seat } = chamberShape(c.seats);
  return { ...c, size: seat, places: hemicycle(c.seats, rows, seat) };
});

/** Every seat of both chambers, two-thirds of each filling as it votes. */
function OverrideDrawing({ at }: Drawn) {
  return (
    <svg viewBox="0 0 960 340" aria-hidden="true" className={styles.drawing}>
      {CHAMBERS.map((c) => (
        <g key={c.id} data-on={at >= c.step} transform={`translate(${c.x} 0)`}>
          <g transform="scale(0.49)">
            {c.places.map((p, i) => (
              <circle key={i} className={styles.seat} data-chamber={c.id} data-yea={i < twoThirds(c.seats)} cx={p.x + c.size / 2} cy={p.y + c.size / 2} r={c.size / 2}
                style={{ "--x": i / c.seats } as CSSProperties} />
            ))}
          </g>
          <text x="235" y="258">{`${c.name} · ${twoThirds(c.seats)} of ${c.seats}`}</text>
        </g>
      ))}
      <g data-on={at >= 4}><rect className={styles.end} data-end="law" x="330" y="282" width="300" height="54" rx="14" /><text x="480" y="318">Law</text></g>
    </svg>
  );
}

/**
 * A diagram beside its steps in words. It plays once when a reader scrolls to it, and can be paused, played again or stepped
 * through. Finished is how it is drawn before any script runs, and how it stays for a reader who has asked for less motion.
 */
export function StepDiagram({ diagram }: { diagram: Diagram }) {
  const last = diagram.steps.length;
  const box = useRef<HTMLElement>(null);
  const [at, setAt] = useState(last);
  const [playing, setPlaying] = useState(false);

  const play = () => { setAt((now) => (now === last ? 1 : now)); setPlaying(true); };
  const go = (by: number) => { setPlaying(false); setAt((now) => Math.min(last, Math.max(1, now + by))); };

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return whenInView(box.current!, "35%", play);
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (at === last) { setPlaying(false); return; }
    const timer = setTimeout(() => setAt(at + 1), DWELL_MS);
    return () => clearTimeout(timer);
  }, [playing, at, last]);

  return (
    <article ref={box} className={styles.diagram} data-step={at} aria-label={diagram.title}>
      <h3>{diagram.title}</h3>
      <div className={styles.beside}>
        {diagram.id === "bill" ? <BillDrawing at={at} /> : <OverrideDrawing at={at} />}
        <ol className={styles.steps}>
          {diagram.steps.map((s, i) => <li key={s.title} aria-current={i + 1 === at ? "step" : undefined}><strong>{s.title}</strong><span>{s.text}</span></li>)}
        </ol>
      </div>
      <div className={styles.controls}>
        <button type="button" onClick={() => (playing ? setPlaying(false) : play())}>{playing ? "Pause" : "Play"}</button>
        <button type="button" disabled={at === 1} onClick={() => go(-1)}>Back</button>
        <button type="button" disabled={at === last} onClick={() => go(1)}>Next</button>
      </div>
    </article>
  );
}
