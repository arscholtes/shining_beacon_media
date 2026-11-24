"use server";

import { redirect } from "next/navigation";
import { redeemLink, requestLink, sessionFor } from "../../lib/db/accounts.ts";
import { locationOf } from "../../lib/db/reader.ts";
import { sendSignInLink } from "../../lib/mail.ts";
import { keepSession } from "../../lib/viewer.ts";

/** Sends a sign-in link to the address in the form. */
export async function emailLink(form: FormData): Promise<void> {
  const email = String(form.get("email")).trim();
  const site = process.env.SITE_URL;
  if (!site) throw new Error("SITE_URL is not set; see .env.example");
  const token = await requestLink(email);
  await sendSignInLink(email, `${site}/sign-in/confirm?token=${token}`);
  redirect("/sign-in?sent=1");
}

/** Uses the link up and signs this browser in. */
export async function useLink(form: FormData): Promise<void> {
  const session = await redeemLink(String(form.get("token")));
  if (!session) redirect("/sign-in?expired=1");
  await keepSession(session);
  const reader = (await sessionFor(session))!;
  redirect((await locationOf(reader.userId)).length ? "/you" : "/start");
}
