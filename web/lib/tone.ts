// Which colour a vote or a party is drawn in. Votes are never party colours; party colours ring an avatar and nothing else.

export type Tone = "yea" | "nay" | "none";
export type Ring = "dem" | "rep" | "other";

/** @return [Tone] the colour for a member's recorded vote; the word shown stays the source's */
export function optionTone(option: string): Tone {
  if (option === "Yea" || option === "Aye") return "yea";
  if (option === "Nay" || option === "No") return "nay";
  return "none";
}

/** @return [Ring] the avatar-ring colour for a party as any source spells it */
export function partyRing(party: string | null): Ring {
  if (!party) return "other";
  if (party === "D" || party.startsWith("Democrat")) return "dem";
  if (party === "R" || party.startsWith("Republican")) return "rep";
  return "other";
}
