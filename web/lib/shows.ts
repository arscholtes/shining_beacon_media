// How the lineup is named wherever it is listed. No time slot is shown until the schedule is set.

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

/** @return [string] the lineup's heading for `count` shows, the number in words: "Seven shows" */
export function lineupTitle(count: number): string {
  return `${WORDS[count] ?? count} ${count === 1 ? "show" : "shows"}`;
}
