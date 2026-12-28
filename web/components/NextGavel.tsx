"use client";
import { clockText, type Gavel } from "../lib/floor.ts";
import { useNow } from "./useNow.ts";

/** Counts down to the next time a chamber is due back. The time itself is in words; the ticking digits are for the eye only. */
export function NextGavel({ gavel }: { gavel: Gavel }) {
  const { now, still } = useNow(gavel.at, null);

  return (
    <p className="next-gavel">
      <span className="eyebrow">Next gavel</span>
      <span><b>{gavel.name}</b> {gavel.when}</span>
      {now !== null && now >= gavel.at ? <span className="small">Due back now; not yet confirmed.</span>
        : <span className="mono clock" aria-hidden="true">{now === null ? "\u00a0" : clockText(gavel.at - now, !still)}</span>}
    </p>
  );
}
