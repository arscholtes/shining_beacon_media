"use client";
import { clockText, type Gavel } from "../lib/floor.ts";
import { useNow } from "./useNow.ts";

/**
 * Counts down to the next time a chamber is due back. The time itself is in words; the ticking digits are for the eye only.
 * @param seconds [boolean] whether the digits show seconds; without them the clock changes once a minute
 * @param from [number | null] the moment the page was drawn, so the clock shows before the page loads; null shows none until then
 */
export function NextGavel({ gavel, seconds, from }: { gavel: Gavel; seconds: boolean; from: number | null }) {
  const { now, still } = useNow(gavel.at, from, seconds);

  return (
    <p className="next-gavel">
      <span className="eyebrow">Next gavel</span>
      <span><b>{gavel.name}</b> {gavel.when}</span>
      {now !== null && now >= gavel.at ? <span className="small">Due back now; not yet confirmed.</span>
        : <span className="mono clock" aria-hidden="true">{now === null ? "\u00a0" : clockText(gavel.at - now, seconds && !still)}</span>}
    </p>
  );
}
