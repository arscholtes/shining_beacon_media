// The Explainers page's two diagrams, in words an editor has approved, and how the page groups its glossary.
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

/** A diagram that plays a step at a time; `id` names its drawing. */
export type Diagram = { id: "bill" | "override"; title: string; steps: { title: string; text: string }[] };

/** Both rest on Article I, Section 7 of the Constitution. */
export const DIAGRAMS: Diagram[] = [
  { id: "bill", title: "How a bill becomes law", steps: [
    { title: "The House passes it", text: "A bill can start in either chamber, except one that raises revenue, which has to start in the House. This one starts in the House." },
    { title: "The Senate passes it", text: "Both chambers have to agree to the same words. If the Senate changes them, the House has to agree to the change." },
    { title: "It goes to the President", text: "The President has ten days, Sundays excepted, to act on it." },
    { title: "Three ways it can end", text: "Signed, it is law. Left unsigned for ten days, it is law too, unless Congress has adjourned by then. Returned with objections, it is vetoed." },
  ] },
  { id: "override", title: "Overriding a veto", steps: [
    { title: "The President returns the bill", text: "It goes back to the chamber where it started, with the President’s objections. Here, that is the House." },
    { title: "The House votes again", text: "Two-thirds have to agree: 290 of 435 when every seat is filled and every member votes." },
    { title: "Then the Senate votes", text: "Two-thirds again: 67 of 100 when every senator votes. Each vote is by name, and the names go in the chamber’s Journal." },
    { title: "It is law without the President", text: "When both chambers reach two-thirds, the bill is law. If either falls short, the veto stands." },
  ] },
];
