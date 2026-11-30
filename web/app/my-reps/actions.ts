"use server";

import { peopleFor, type Legislator } from "../../lib/db/record.ts";
import { districtsFor } from "../../lib/geocoder.ts";
import { easternToday } from "../../lib/dates.ts";

export type RepsAnswer = { people: Legislator[] } | { problem: "unmatched" | "unreachable" } | null;

/** Finds who represents an address. The address is used once, for the lookup, and is neither stored nor logged. */
export async function findReps(_previous: RepsAnswer, form: FormData): Promise<RepsAnswer> {
  let divisions: string[] | null;
  try {
    divisions = await districtsFor(String(form.get("address")));
  } catch (error) {
    // The message carries the geocoder's status and never the address.
    console.error(`district lookup failed: ${(error as Error).message}`);
    return { problem: "unreachable" };
  }
  if (!divisions) return { problem: "unmatched" };
  return { people: await peopleFor(divisions, easternToday()) };
}
