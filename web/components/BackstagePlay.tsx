"use client";
import { useEffect, useRef } from "react";
import type { Strip } from "../lib/backstage.ts";
import { stage } from "../lib/stage.ts";
import { STUDIOS } from "../lib/studios.ts";
import styles from "./BackstagePlay.module.css";
import { DAY } from "./BackstageStrip.tsx";
import { StudioBackdrop } from "./StudioBackdrop.tsx";
import { stopSkit, takeKeyboard, useStage } from "./useStage.ts";

/**
 * Backstage's play button. Pressed, the week's strips are acted out one after another, each in its own studio, in a window of
 * the page above them.
 * @param strips [Strip[]] the week on the page, newest first
 * @param thisWeek whether that is the current week
 */
export function BackstagePlay({ strips, thisWeek }: { strips: Strip[]; thisWeek: boolean }) {
  const now = useStage(), box = useRef<HTMLDivElement>(null);
  if (strips.length === 0) return null;
  return (
    <div ref={box}>
      {now.on === "skit"
        ? <><StudioBackdrop week={now.strips} at={now.at} /><WeekPlaying strips={now.strips} at={now.at} onStop={() => stopSkit(box.current!)} /></>
        : (
          <div className={styles.play}>
            <button type="button" className="button primary" onClick={() => stage.set({ on: "skit", strips: [...strips].reverse(), at: 0 })}>{thisWeek ? "Play this week" : "Play the week"}</button>
          </div>
        )}
    </div>
  );
}

/** The window the week plays in: whose day it is, which studio, and a way to stop. The studio and its crew are behind it. */
export function WeekPlaying({ strips, at, onStop }: { strips: Strip[]; at: number; onStop: () => void }) {
  const { date, showId, clock } = strips[at]!, studio = STUDIOS[showId]!, view = useRef<HTMLElement>(null);
  useEffect(() => { view.current!.scrollIntoView({ behavior: "smooth" }); }, []);
  return (
    <section ref={view} aria-label="This week’s strips, playing" className={styles.window} data-stretch>
      <p className={styles.where}><strong>{DAY.format(new Date(date))}</strong> <span>{[`Studio ${studio.num}`, studio.room, clock].filter(Boolean).join(" · ")}</span></p>
      <button type="button" ref={takeKeyboard} onClick={onStop}>Stop</button>
    </section>
  );
}
