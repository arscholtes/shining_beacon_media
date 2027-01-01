"use client";
import { useEffect, useState } from "react";

/**
 * The time now, kept current until a moment comes. It ticks each second, or each minute where the page shows no seconds or
 * for a reader who asked for less motion.
 * @param until [number] the moment the ticking stops, in milliseconds
 * @param from [number | null] the time to start from, before the page has loaded: the server's own, or null to show none until then
 * @param seconds [boolean] whether the page shows seconds at all
 * @return [{ now: number | null; still: boolean }] still is true when it ticks by the minute
 */
export function useNow<From extends number | null>(until: number, from: From, seconds = true): { now: number | From; still: boolean } {
  const [now, setNow] = useState<number | From>(from);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const byMinute = query.matches || !seconds;
      const at = Date.now(), every = byMinute ? 60_000 : 1000;
      setStill(byMinute);
      setNow(at);
      // Wakes as the last shown figure is due to change, so the clock never drifts or skips.
      if (at < until) timer = setTimeout(tick, ((until - at) % every) + 1);
    };
    tick();
    query.addEventListener("change", tick);
    return () => { clearTimeout(timer); query.removeEventListener("change", tick); };
  }, [until, seconds]);

  return { now, still };
}
