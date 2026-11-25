// Who a reader is: sign-in links, sessions, and removing an account. Reading and writing them happens only here.
import { createHash, randomBytes } from "node:crypto";
import { sql } from "./client.ts";

type Sql = typeof sql;

export type Session = { userId: string; email: string };

export const LINK_MINUTES = 15;
export const SESSION_DAYS = 30;

// The reader holds the token and the database holds only its hash, so a copy of these tables signs nobody in.
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

/**
 * @param email [string] the address the link will be sent to
 * @return [Promise<string>] the token that signs that address in, once
 */
export async function requestLink(email: string, q: Sql = sql): Promise<string> {
  const token = newToken();
  await q`insert into reader.login_link (token_hash, email, expires_at)
          values (${hashOf(token)}, ${email.trim().toLowerCase()}, now() + make_interval(mins => ${LINK_MINUTES}))`;
  return token;
}

/**
 * Uses a sign-in link up and starts a session for its reader, creating their account the first time.
 * @return [Promise<string | null>] the token for this browser to keep, or null when the link is unknown, used or expired
 */
export async function redeemLink(token: string, q: Sql = sql): Promise<string | null> {
  const [link] = await q<{ email: string }[]>`
    update reader.login_link set used_at = now()
    where token_hash = ${hashOf(token)} and used_at is null and expires_at > now() returning email`;
  if (!link) return null;
  const [user] = await q<{ id: string }[]>`
    insert into reader.app_user (email) values (${link.email})
    on conflict (email) do update set email = excluded.email returning id`;
  return startSession(user!.id, q);
}

/** @return [Promise<string>] the token for a browser to keep, for a new session of this reader */
export async function startSession(userId: string, q: Sql = sql): Promise<string> {
  const session = newToken();
  await q`insert into reader.session (token_hash, user_id, expires_at)
          values (${hashOf(session)}, ${userId}, now() + make_interval(days => ${SESSION_DAYS}))`;
  return session;
}

/** @return [Promise<Session | null>] who a browser's token belongs to, or null when it is missing, ended or expired */
export async function sessionFor(token: string | undefined, q: Sql = sql): Promise<Session | null> {
  if (!token) return null;
  const [row] = await q<Session[]>`
    select u.id as "userId", u.email from reader.session s join reader.app_user u on u.id = s.user_id
    where s.token_hash = ${hashOf(token)} and s.expires_at > now()`;
  return row ?? null;
}

/** Signs one browser out. */
export async function endSession(token: string, q: Sql = sql): Promise<void> {
  await q`delete from reader.session where token_hash = ${hashOf(token)}`;
}

/** Removes a reader and every row about them. Their sessions, districts, follows and alerts go with the account row. */
export async function eraseUser(userId: string, q: Sql = sql): Promise<void> {
  await q`with gone as (delete from reader.app_user where id = ${userId} returning email)
          delete from reader.login_link where email in (select email from gone)`;
}
