// How a roll call's page words what the record holds: answers in the source's own words, never worked out again.
import { congressName, ordinal } from "./bill.ts";
import type { VoteMember } from "./db/vote.ts";

// Answers the chambers' files and Voteview use, in the order the page lists them; anything else is a candidate's name.
const ORDER = ["Yea", "Aye", "Guilty", "Nay", "No", "Not Guilty", "Present", "Present, Giving Live Pair", "Not Voting",
  "Paired Yea", "Announced Yea", "Announced Nay", "Paired Nay"];
const TOTAL_NAMES: Record<string, string> = { yea: "Yea", nay: "Nay", present: "Present", not_voting: "Not voting" };

export type AnswerGroup = { option: string; members: VoteMember[] };

/** @return [AnswerGroup[]] members grouped by answer: candidates first, most votes first, then the answers in ORDER; each group by name */
export function answerGroups(members: VoteMember[]): AnswerGroup[] {
  const groups = new Map<string, VoteMember[]>();
  for (const m of members) groups.set(m.option, [...(groups.get(m.option) ?? []), m]);
  const rank = (option: string) => (ORDER.includes(option) ? ORDER.indexOf(option) : -1);
  return [...groups.entries()]
    .map(([option, list]) => ({ option, members: list.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => rank(a.option) - rank(b.option) || b.members.length - a.members.length || a.option.localeCompare(b.option));
}

/** @return [string] the source's own totals as it states them, e.g. "Yea 2 · Nay 0" or "Hastert 228 · Pelosi 201" */
export function statedTotalsText(totals: Record<string, number>): string {
  return Object.entries(totals).map(([name, n]) => `${TOTAL_NAMES[name] ?? name} ${n}`).join(" · ");
}

/** @return [string] the chamber's roll number and session, or Voteview's own number for a vote that has none */
export function rollLabel(v: { rollNumber: number | null; session: number | null; congress: number | null; chamber: string | null; id: string }): string {
  const where = [v.chamber, v.congress && congressName(v.congress) + (v.session ? `, ${ordinal(v.session)} session` : "")].filter(Boolean).join(" · ");
  if (v.rollNumber !== null) return `Roll call ${v.rollNumber} · ${where}`;
  const voteview = /-v(\d+)$/.exec(v.id);
  return `${voteview ? `Voteview’s roll call ${voteview[1]}` : "Roll call"} · ${where}`;
}
