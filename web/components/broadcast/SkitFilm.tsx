"use client";
import { useEffect, useRef, useState } from "react";
import { SEASON, type Strip } from "../../lib/backstage.ts";
import { stage } from "../../lib/stage.ts";
import { STUDIOS } from "../../lib/studios.ts";
import { DAY } from "../BackstageStrip.tsx";
import { StudioBackdrop } from "../StudioBackdrop.tsx";
import { useStage } from "../useStage.ts";
import styles from "./SkitFilm.module.css";

declare global { interface Window { /** our recorder's ear; only it adds this (becs film) */ __film?: (said: string) => void } }

/** How long the opening and closing cards stay up, in milliseconds. */
const OPENS = 3000, CLOSES = 5000;

const tell = (kind: "start" | "over") => window.__film?.(JSON.stringify({ kind, wall: performance.timeOrigin + performance.now() }));

/** Waits for the page's type and the studio's drawings, so the film never opens on a room still being drawn. */
async function drawn(film: HTMLElement): Promise<void> {
  await document.fonts.ready;
  await Promise.all([...film.querySelectorAll("img")].filter((i) => !i.complete).map((i) => new Promise<void>((done, fail) => {
    i.addEventListener("load", () => done());
    i.addEventListener("error", () => fail(new Error(`${i.src} did not load`)));
  })));
}

/** What a skit's film ends on: the facts it took from the record, that the crew are made up, and where the story is. */
export function ClosingCard({ strip }: { strip: Strip }) {
  return (
    <div className={styles.card}>
      {strip.facts.length > 0 && <><p className={styles.kicker}>What is real in it</p><ul className={styles.facts}>{strip.facts.map((f, i) => <li key={i}>{f.says}</li>)}</ul></>}
      <p className={styles.note}>The crew are made-up characters. An AI writer drafts each strip. It posts unless a person stops it.</p>
      <p className={styles.note}>Read the whole story at shiningbeaconmedia.com/backstage</p>
    </div>
  );
}

/** One skit as a film, from an opening card to a closing one, with the skit between them exactly as the site plays it. */
export function SkitFilm({ strip }: { strip: Strip }) {
  const [part, setPart] = useState<"opening" | "skit" | "closing">("opening"), film = useRef<HTMLDivElement>(null);
  const { on } = useStage(), studio = STUDIOS[strip.showId]!, day = DAY.format(new Date(strip.date));

  useEffect(() => {
    let timer = 0, gone = false;
    drawn(film.current!).then(() => {
      if (gone) return;
      tell("start");
      timer = window.setTimeout(() => { stage.set({ on: "skit", strips: [strip], at: 0 }); setPart("skit"); }, OPENS);
    });
    return () => { gone = true; clearTimeout(timer); };
  }, [strip]);

  useEffect(() => { if (part === "skit" && on === "nothing") setPart("closing"); }, [part, on]);
  useEffect(() => {
    if (part !== "closing") return;
    const timer = window.setTimeout(() => tell("over"), CLOSES);
    return () => clearTimeout(timer);
  }, [part]);

  return (
    <div ref={film} className={styles.film} data-part={part}>
      <StudioBackdrop showId={strip.showId} strip={strip} />
      <section className={styles.stage} data-stretch aria-label={`${day}: the skit`}>
        <p className={styles.where}>{[day, `Studio ${studio.num}`, strip.clock].filter(Boolean).join(" · ")}</p>
      </section>
      <div className={styles.veil}>
        {part === "closing" ? <ClosingCard strip={strip} /> : (
          <div className={styles.card}>
            <p className={styles.kicker}>{`Backstage · ${SEASON}`}</p>
            <h1>{day}</h1>
            <p className={styles.sub}>{[`Studio ${studio.num}`, studio.room, strip.clock].filter(Boolean).join(" · ")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
