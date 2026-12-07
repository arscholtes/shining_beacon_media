// Which of the site's two addresses a request came in on, and what follows from it for sign-in and the admin.
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { adminAccess, adminSettings, linkMayBeSent, siteOn } from "./admin.ts";
import type { Session } from "./db/accounts.ts";
import { viewer } from "./viewer.ts";

const requestHost = async () => (await headers()).get("host");

/** @return [Promise<boolean>] whether this request came in on the admin's address */
export async function onAdminAddress(): Promise<boolean> {
  const settings = adminSettings();
  return siteOn(settings, await requestHost()) === settings.admin;
}

/** @return [Promise<string>] the address sign-in links and passkeys belong to for this request */
export async function requestSite(): Promise<string> {
  return siteOn(adminSettings(), await requestHost());
}

/** @return [Promise<boolean>] whether a sign-in link may be emailed to this address from where the request came in */
export async function mayEmailLink(email: string): Promise<boolean> {
  return linkMayBeSent(adminSettings(), await requestHost(), email);
}

/** @return [Promise<Session>] the signed-in member of staff; anyone else is sent to sign in or shown "not found" */
export async function requireStaff(): Promise<Session> {
  const staff = await viewer();
  const access = adminAccess(adminSettings(), await requestHost(), staff);
  if (access === "sign-in") redirect("/sign-in");
  if (access === "not-found") notFound();
  return staff!;
}
