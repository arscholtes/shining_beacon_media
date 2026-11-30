// How a member's page words what the record holds. A result is always the source's own; nothing here works one out.

export type Tone = "yea" | "nay" | "nv" | "other";

const YEA = ["Yea", "Aye"];
const NAY = ["Nay", "No"];
// Answers that cast neither yea nor nay: the chambers count a pair or an announcement as not voting.
const NO_VOTE = ["Not Voting", "Present", "Paired Yea", "Paired Nay", "Announced Yea", "Announced Nay"];

/** @return [Tone] the colour of a member's answer; "other" is a candidate's name in an election for Speaker */
export function voteTone(option: string): Tone {
  if (YEA.includes(option)) return "yea";
  if (NAY.includes(option)) return "nay";
  if (NO_VOTE.includes(option)) return "nv";
  return "other";
}

/** @return [string] the source's own result, or a note that the source gives none (Voteview has none before 1989) */
export function resultText(result: string | null): string {
  return result ?? "Not in our source";
}

/** @return [string] the flag beside a vote: against a stated position first, then against their party */
export function flagOf(row: { saidNotVoted: boolean; brokeWithParty: boolean }): string {
  if (row.saidNotVoted) return "SAID ≠ VOTED";
  if (row.brokeWithParty) return "BROKE WITH PARTY";
  return "—";
}

export type Service = {
  party: string | null; place: string | null; sitting: boolean; servingSince: string | null; nextElection: number | null;
  firstYear: number | null; lastYear: number | null;
};

/** @return [string] party, seat, then a sitting member's start and next election, or the years a former member served */
export function serviceLine(m: Service): string {
  const parts = [m.party, m.place].filter((p): p is string => Boolean(p));
  if (m.sitting) {
    if (m.servingSince) parts.push(`Serving since ${m.servingSince.slice(0, 4)}`);
    if (m.nextElection) parts.push(`Next election ${m.nextElection}`);
  } else if (m.firstYear && m.lastYear) {
    parts.push(`Served ${m.firstYear}–${m.lastYear}`);
  }
  return parts.join(" · ");
}

/** @return [string] the first letters of a name's first and last words, shown where a photo would be */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  return words.length > 1 ? first + words[words.length - 1]![0] : first;
}

/** @return [string] a member's id from the path segments of their address; an Open States id carries a slash, plain or encoded */
export function memberIdFrom(segments: string[]): string {
  return segments.map(decodeURIComponent).join("/");
}
