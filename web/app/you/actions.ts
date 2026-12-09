"use server";

import type { PublicKeyCredentialCreationOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { endSession, eraseUser } from "../../lib/db/accounts.ts";
import { removePasskey } from "../../lib/db/passkeys.ts";
import { finishRegistration, registrationOptions } from "../../lib/passkey.ts";
import { requestSite } from "../../lib/site.ts";
import { requireViewer, SESSION_COOKIE } from "../../lib/viewer.ts";

/** Signs this browser out. */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await endSession(token);
  jar.delete(SESSION_COOKIE);
  redirect("/");
}

/** Removes the signed-in reader's account and everything kept about them. */
export async function deleteAccount(): Promise<void> {
  const { userId } = await requireViewer();
  await eraseUser(userId);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/sign-in");
}

/** @return what the browser needs to ask this device to make a passkey for the signed-in reader */
export async function passkeyOptions(): Promise<PublicKeyCredentialCreationOptionsJSON> {
  return registrationOptions(await requireViewer(), undefined, await requestSite());
}

/** Keeps the passkey a device just made. Returns whether it was accepted. */
export async function addPasskey(response: RegistrationResponseJSON): Promise<{ added: boolean }> {
  const { userId } = await requireViewer();
  const added = await finishRegistration(userId, response, undefined, await requestSite());
  revalidatePath("/you");
  revalidatePath("/start");
  revalidatePath("/admin");
  return { added };
}

/** Removes one of the signed-in reader's passkeys. */
export async function forgetPasskey(form: FormData): Promise<void> {
  const { userId } = await requireViewer();
  await removePasskey(userId, String(form.get("id")));
  revalidatePath("/you");
}
