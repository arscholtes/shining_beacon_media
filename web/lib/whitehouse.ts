// How the White House pages word and lay out what the record holds: the departments in the order of succession, the
// Cabinet table's seats, and an override vote's outcome as the source's action code gives it.

/** The fifteen executive departments, in the order of presidential succession, with the short name a seat shows. */
export const DEPARTMENTS = [
  { id: "us-dos", short: "STATE" }, { id: "us-treasury", short: "TREAS" }, { id: "us-dod", short: "DOD" }, { id: "us-doj", short: "DOJ" },
  { id: "us-doi", short: "DOI" }, { id: "us-usda", short: "USDA" }, { id: "us-doc", short: "DOC" }, { id: "us-dol", short: "DOL" },
  { id: "us-hhs", short: "HHS" }, { id: "us-hud", short: "HUD" }, { id: "us-dot", short: "DOT" }, { id: "us-doe", short: "DOE" },
  { id: "us-ed", short: "ED" }, { id: "us-va", short: "VA" }, { id: "us-dhs", short: "DHS" },
] as const;

// The Library of Congress's action codes for a vote to override a veto.
const OVERRIDE: Record<string, "passed" | "failed"> = { "32000": "passed", "34000": "passed", "33000": "failed", "35000": "failed" };

/** @return [{ left: number; top: number }[]] each seat's centre around an oval table, in percent, the first at the head */
export function cabinetSeats(count: number): { left: number; top: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
    return { left: 50 + 42 * Math.cos(angle), top: 50 + 41 * Math.sin(angle) };
  });
}

/** @return ["passed" | "failed"] the outcome an override action's code records */
export function overrideTone(code: string): "passed" | "failed" {
  const tone = OVERRIDE[code];
  if (!tone) throw new Error(`not an override action code: ${code}`);
  return tone;
}
