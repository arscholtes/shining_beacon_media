// Who is looking at a page, from the session cookie.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { KNOWN_BROWSER_DAYS, rememberBrowser, SESSION_DAYS, sessionFor, type Session } from "./db/accounts.ts";
import { SIGNED_IN_COOKIE } from "./signed-in.ts";

export const SESSION_COOKIE = "sbm_session";
/** Outlasts signing out: tells password sign-in that a reader has signed in on this browser before. */
export const BROWSER_COOKIE = "sbm_browser";
/** Set by a sign-in that used no passkey: this browser is due one offer of the passkey window. */
export const OFFER_COOKIE = "sbm_passkey_offer";
/** Set when a reader ticks "Don't ask again on this device". */
export const NO_OFFER_COOKIE = "sbm_no_passkey_offer";
const OFFER_SECONDS = 10 * 60;
const NO_OFFER_SECONDS = 365 * 86_400;

const browserCookie = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

/** @return [Promise<Session | null>] the signed-in reader, or null */
export async function viewer(): Promise<Session | null> {
  return sessionFor((await cookies()).get(SESSION_COOKIE)?.value);
}

/** @return [Promise<Session>] the signed-in reader; sends anyone else to the sign-in page */
export async function requireViewer(): Promise<Session> {
  return (await viewer()) ?? redirect("/sign-in");
}

/** Gives this browser a session token for as long as the session lasts, and marks the browser as known to its reader. */
export async function keepSession(token: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400,
  });
  jar.set(SIGNED_IN_COOKIE, "1", { httpOnly: false, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400 });
  const reader = (await sessionFor(token))!;
  jar.set(BROWSER_COOKIE, await rememberBrowser(reader.userId, jar.get(BROWSER_COOKIE)?.value), browserCookie(KNOWN_BROWSER_DAYS * 86_400));
}

/** Takes the session token and its signed-in marker off this browser. */
export async function forgetSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(SIGNED_IN_COOKIE);
}

/** Marks this browser for one offer of the passkey window, unless it asked not to be asked again. */
export async function offerPasskey(): Promise<void> {
  const jar = await cookies();
  if (jar.get(NO_OFFER_COOKIE)) return;
  jar.set(OFFER_COOKIE, "1", browserCookie(OFFER_SECONDS));
}

/** @return [Promise<string | null>] the signed-in address the passkey window is due for on this browser, or null when none is */
export async function passkeyOfferFor(): Promise<string | null> {
  const jar = await cookies();
  if (!jar.get(OFFER_COOKIE) || jar.get(NO_OFFER_COOKIE)) return null;
  return (await viewer())?.email ?? null;
}

/**
 * Uses up this browser's offer of the passkey window.
 * @param stopAsking [boolean] the reader ticked "Don't ask again on this device": no offer on this browser for a year
 */
export async function endPasskeyOffer(stopAsking: boolean): Promise<void> {
  const jar = await cookies();
  jar.delete(OFFER_COOKIE);
  if (stopAsking) jar.set(NO_OFFER_COOKIE, "1", browserCookie(NO_OFFER_SECONDS));
}
