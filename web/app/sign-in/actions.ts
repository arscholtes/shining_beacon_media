"use server";

import type { AuthenticationResponseJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminSettings, mayUsePassword } from "../../lib/admin.ts";
import { passwordSignIn, redeemLink, requestLink, sessionFor } from "../../lib/db/accounts.ts";
import { locationOf } from "../../lib/db/reader.ts";
import { sendSignInLink } from "../../lib/mail.ts";
import { finishSignIn, signInOptions } from "../../lib/passkey.ts";
import { mayEmailLink, onAdminAddress, requestSite } from "../../lib/site.ts";
import { BROWSER_COOKIE, keepSession, offerPasskey } from "../../lib/viewer.ts";

/** @return where a reader lands after signing in: the admin on its address, else their front page or the first-run steps */
async function landing(userId: string): Promise<string> {
  if (await onAdminAddress()) return "/admin";
  return (await locationOf(userId)).length ? "/" : "/start";
}

/** Signs this browser in with the email and password in the form. Every refusal lands on the same message. */
export async function signInWithPassword(form: FormData): Promise<void> {
  const email = String(form.get("email"));
  const browser = (await cookies()).get(BROWSER_COOKIE)?.value;
  const session = mayUsePassword(adminSettings(), email) ? await passwordSignIn(email, String(form.get("password")), browser) : null;
  if (!session) redirect("/sign-in?refused=1");
  await keepSession(session);
  await offerPasskey();
  const reader = (await sessionFor(session))!;
  redirect(await landing(reader.userId));
}

/** Sends a sign-in link to the address in the form. */
export async function emailLink(form: FormData): Promise<void> {
  const email = String(form.get("email")).trim();
  // The same screen follows either way, so the form never says who is staff.
  if (await mayEmailLink(email)) {
    const token = await requestLink(email);
    await sendSignInLink(email, `${await requestSite()}/sign-in/confirm?token=${token}`);
  }
  redirect("/sign-in?sent=1");
}

/** Uses the link up and signs this browser in. */
export async function useLink(form: FormData): Promise<void> {
  const session = await redeemLink(String(form.get("token")));
  if (!session) redirect("/sign-in?expired=1");
  await keepSession(session);
  await offerPasskey();
  const reader = (await sessionFor(session))!;
  redirect(await landing(reader.userId));
}

/** @return what the browser needs to ask this device for a passkey sign-in */
export async function passkeySignInOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  return signInOptions(undefined, await requestSite());
}

/** Signs this browser in with a passkey. Returns a message only when the passkey is refused. */
export async function signInWithPasskey(response: AuthenticationResponseJSON): Promise<{ refused: string }> {
  const session = await finishSignIn(response, undefined, await requestSite());
  if (!session) return { refused: "That passkey was not accepted. Sign in another way." };
  await keepSession(session);
  const reader = (await sessionFor(session))!;
  redirect(await landing(reader.userId));
}
