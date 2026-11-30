"use server";

import { redirect } from "next/navigation";
import { ALERT_KINDS } from "../../lib/alerts.ts";
import { locationOf, saveLocation, setAlerts, setFollows } from "../../lib/db/reader.ts";
import { peopleFor, shows } from "../../lib/db/record.ts";
import { districtsFor } from "../../lib/geocoder.ts";
import { requireViewer } from "../../lib/viewer.ts";
import { easternToday } from "../../lib/dates.ts";

const today = () => easternToday();
const ticked = (form: FormData, name: string) => form.getAll(name).map(String);

/** Step 1: finds the districts for the address in the form and keeps the districts. */
export async function saveAddress(form: FormData): Promise<void> {
  const { userId } = await requireViewer();
  let divisions: string[] | null;
  try {
    divisions = await districtsFor(String(form.get("address")));
  } catch (error) {
    // The message carries the geocoder's status and never the address.
    console.error(`district lookup failed: ${(error as Error).message}`);
    redirect("/start?step=1&problem=unreachable");
  }
  if (!divisions) redirect("/start?step=1&problem=unmatched");
  await saveLocation(userId, divisions);
  redirect("/start?step=2");
}

/** Step 2: follows exactly the ticked people, out of the reader's own. */
export async function savePeople(form: FormData): Promise<void> {
  const { userId } = await requireViewer();
  const theirs = new Set((await peopleFor(await locationOf(userId), today())).map((p) => p.id));
  await setFollows(userId, "person", ticked(form, "person").filter((id) => theirs.has(id)));
  redirect("/start?step=3");
}

/** Step 3: keeps exactly the ticked alerts. */
export async function saveAlerts(form: FormData): Promise<void> {
  const { userId } = await requireViewer();
  const offered = new Set<string>(ALERT_KINDS.map((k) => k.id));
  await setAlerts(userId, ticked(form, "alert").filter((id) => offered.has(id)));
  redirect("/start?step=4");
}

/** Step 4: follows exactly the ticked shows and finishes. */
export async function saveShows(form: FormData): Promise<void> {
  const { userId } = await requireViewer();
  const real = new Set((await shows()).map((s) => s.id));
  await setFollows(userId, "show", ticked(form, "show").filter((id) => real.has(id)));
  redirect("/");
}
