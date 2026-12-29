"use client";
import { useEffect, useState } from "react";

/**
 * The time now, kept current until a moment comes. It ticks each second, or each minute for a reader who asked for less motion.
 * @param until [number] the moment the ticking stops, in milliseconds
 * @return [{ now: number | null; still: boolean }] now is null until the page has loaded; still is true when it ticks by the minute
 */
export function useNow(until: number): { now: number | null; still: boolean } {
  const [now, setNow] = useState<number | null>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const at = Date.now(), every = query.matches ? 60_000 : 1000;
      setStill(query.matches);
      setNow(at);
      // Wakes as the last shown figure is due to change, so the clock never drifts or skips.
      if (at < until) timer = setTimeout(tick, ((until - at) % every) + 1);
    };
    tick();
    query.addEventListener("change", tick);
    return () => { clearTimeout(timer); query.removeEventListener("change", tick); };
  }, [until]);

  return { now, still };
}
