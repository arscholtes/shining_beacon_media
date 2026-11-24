"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { endSession, eraseUser } from "../../lib/db/accounts.ts";
import { requireViewer, SESSION_COOKIE } from "../../lib/viewer.ts";

/** Signs this browser out. */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await endSession(token);
  jar.delete(SESSION_COOKIE);
  redirect("/sign-in");
}

/** Removes the signed-in reader's account and everything kept about them. */
export async function deleteAccount(): Promise<void> {
  const { userId } = await requireViewer();
  await eraseUser(userId);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/sign-in");
}
