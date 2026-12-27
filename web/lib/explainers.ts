// How the Explainers page groups its glossary, and the count its veto diagram draws.
import type { GlossaryEntry } from "./sample/explainers.ts";

/** @return [{ letter: string; entries: GlossaryEntry[] }[]] the entries grouped by first letter, in order, only the letters that have one */
export function glossaryByLetter(entries: GlossaryEntry[]): { letter: string; entries: GlossaryEntry[] }[] {
  const groups = new Map<string, GlossaryEntry[]>();
  for (const e of entries) {
    const letter = e.term[0]!.toUpperCase();
    groups.set(letter, [...(groups.get(letter) ?? []), e]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([letter, list]) => ({ letter, entries: list }));
}

/** @return [number] the fewest of `votes` that make two-thirds */
export function twoThirds(votes: number): number {
  return Math.ceil((votes * 2) / 3);
}
