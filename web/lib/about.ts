// How the About, Sources and Entry types pages word what the record holds.

/** Each table that records its source, named in plain words, one and many. */
export const RECORD_LABELS: Record<string, [one: string, many: string]> = {
  bill: ["bill", "bills"], vote_event: ["roll call", "roll calls"], term: ["term in office", "terms in office"],
  person: ["person", "people"], person_identifier: ["outside id for a person", "outside ids for people"],
  committee: ["committee", "committees"], body: ["chamber or office", "chambers and offices"], jurisdiction: ["place", "places"],
  contact: ["contact detail", "contact details"], social_account: ["social account", "social accounts"],
  floor_day: ["floor day", "floor days"], floor_action: ["floor action", "floor actions"], schedule_item: ["weekly list item", "weekly list items"],
};

/** @return [string] what `count` rows of the table are, in plain words */
export function recordLabel(table: string, count: number): string {
  const label = RECORD_LABELS[table];
  if (!label) throw new Error(`no plain-words label for the table ${table}`);
  return count === 1 ? label[0] : label[1];
}

export type EntryType = { kind: string; label: string; text: string; built: boolean };

/** The nine kinds of entry the EntryTypes design board shows, in its order; `built` when the site draws that card. */
export const ENTRY_TYPES: EntryType[] = [
  { kind: "video", label: "Video", text: "Our episodes and clips, deep-linked to the moment a member appears.", built: false },
  { kind: "article", label: "Article", text: "Our reporting that features or quotes the member.", built: false },
  { kind: "vote", label: "Vote", text: "A roll call: the answer, the result, and whether it broke with party.", built: true },
  { kind: "flip", label: "Said ≠ voted", text: "A stated position beside the vote that went the other way, with the source for each.", built: false },
  { kind: "statement", label: "In their words", text: "A sourced quote: a floor speech, a release, an interview.", built: false },
  { kind: "bill", label: "Legislation", text: "A bill they sponsored or cosponsored, with how far it has got.", built: true },
  { kind: "social", label: "Their social posts", text: "A post from an account we follow, quoted in full, with deletions archived.", built: false },
  { kind: "event", label: "Events", text: "Hearings, town halls and markups, to add to a calendar.", built: false },
  { kind: "money", label: "Campaign money", text: "Their latest filing: raised, spent, cash on hand.", built: false },
];
