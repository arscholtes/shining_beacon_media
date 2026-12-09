"use client";
// Plays one lighthouse page: its move from the top as the page loads, then the stage where the move leaves it.
import { useEffect, useState } from "react";
import { lookAt, moveOf, type PageName } from "../../lib/lighthouse.ts";
import { LighthouseStage } from "./LighthouseStage.tsx";

/** How often the stage's values are worked out again, as on the board; the motion between is CSS. */
const TICK_MS = 100;

/** A lighthouse page, played from the moment it loaded. */
export function LighthousePlayer({ page }: { page: PageName }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const end = moveOf(page)?.seconds ?? 0;
    // Seconds since the page began loading, the clock its CSS animations also started on.
    const tick = () => {
      const now = performance.now() / 1000;
      setSeconds(now);
      if (now >= end) clearInterval(timer);
    };
    const timer = setInterval(tick, TICK_MS);
    tick();
    return () => clearInterval(timer);
  }, [page]);
  return <LighthouseStage look={lookAt(page, seconds)} />;
}
