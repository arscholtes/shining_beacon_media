// Who is looking at a page, from the session cookie.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_DAYS, sessionFor, type Session } from "./db/accounts.ts";

export const SESSION_COOKIE = "sbm_session";

/** @return [Promise<Session | null>] the signed-in reader, or null */
export async function viewer(): Promise<Session | null> {
  return sessionFor((await cookies()).get(SESSION_COOKIE)?.value);
}

/** @return [Promise<Session>] the signed-in reader; sends anyone else to the sign-in page */
export async function requireViewer(): Promise<Session> {
  return (await viewer()) ?? redirect("/sign-in");
}

/** Gives this browser a session token for as long as the session lasts. */
export async function keepSession(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400,
  });
}
