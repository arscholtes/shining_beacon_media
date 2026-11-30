// How the Courts pages lay out what the record holds: the bench's seating and a reader's state.

const STATE = /^(ocd-division\/country:us\/(?:state|district|territory):[a-z]+)/;

/** @return [number[]] for each seat left to right as the audience sees it, the seniority of the justice in it (0 is the Chief Justice) */
export function benchSeats(count: number): number[] {
  const juniors = Array.from({ length: count - 1 }, (_, i) => i + 1);
  // The senior associate sits at the Chief's right, which is the audience's left; the rest alternate outward.
  const left = juniors.filter((n) => n % 2 === 1).reverse();
  const right = juniors.filter((n) => n % 2 === 0);
  return [...left, 0, ...right];
}

/** @return [string | null] the state, territory or District a reader's districts sit in, or null when none is on file */
export function stateOf(divisions: string[]): string | null {
  for (const division of divisions) {
    const hit = STATE.exec(division);
    if (hit) return hit[1]!;
  }
  return null;
}
