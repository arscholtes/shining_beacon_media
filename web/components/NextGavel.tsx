"use client";
import { useEffect, useState } from "react";
import { clockText, type Gavel } from "../lib/floor.ts";

/** Counts down to the next time a chamber is due back. The time itself is in words; the ticking digits are for the eye only. */
export function NextGavel({ gavel }: { gavel: Gavel }) {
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
      if (at < gavel.at) timer = setTimeout(tick, ((gavel.at - at) % every) + 1);
    };
    tick();
    query.addEventListener("change", tick);
    return () => { clearTimeout(timer); query.removeEventListener("change", tick); };
  }, [gavel.at]);

  return (
    <p className="next-gavel">
      <span className="eyebrow">Next gavel</span>
      <span><b>{gavel.name}</b> {gavel.when}</span>
      {now !== null && now >= gavel.at ? <span className="small">Due back now; not yet confirmed.</span>
        : <span className="mono clock" aria-hidden="true">{now === null ? "\u00a0" : clockText(gavel.at - now, !still)}</span>}
    </p>
  );
}
