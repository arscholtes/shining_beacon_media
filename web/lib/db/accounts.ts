// Who a reader is: passwords, sign-in links, sessions, the browsers they sign in on, and removing an account. Reading and
// writing them happens only here.
import { createHash, randomBytes } from "node:crypto";
import { hashPassword, passwordMatches } from "../password.ts";
import { sql } from "./client.ts";

type Sql = typeof sql;
type Candidate = { id: string; hash: string };

export type Session = { userId: string; email: string };

export const LINK_MINUTES = 15;
export const SESSION_DAYS = 30;
/** Wrong passwords in a row a browser the account doesn't know may give before each try has to wait. */
export const FREE_WRONG_PASSWORDS = 10;
/** The first wait. Each wrong password after it doubles the wait, up to the longest. */
export const FIRST_WAIT_SECONDS = 30;
export const LONGEST_WAIT_SECONDS = 3600;
/** Wrong passwords in a row after which only a browser the account knows may sign in with a password. */
export const STOP_AFTER_WRONG = 100;
/** Wrong passwords in a row from a known browser after which it is treated like any other. */
export const KNOWN_BROWSER_WRONG = 10;
/** How long a browser stays known after it last signed in. */
export const KNOWN_BROWSER_DAYS = 365;

// The reader holds the token and the database holds only its hash, so a copy of these tables signs nobody in.
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
// A known browser's token is hashed with the account, so accounts that share a browser store values that look unrelated.
const browserHash = (userId: string, token: string) => hashOf(`${userId}:${token}`);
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

/**
 * Makes an account with a password and starts a session for its reader.
 * @return [Promise<string | null>] the token for this browser to keep, or null when the address already has an account
 */
export async function createAccount(email: string, password: string, q: Sql = sql): Promise<string | null> {
  const [user] = await q<{ id: string }[]>`
    insert into reader.app_user (email, password_hash) values (${email.trim().toLowerCase()}, ${await hashPassword(password)})
    on conflict (email) do nothing returning id`;
  return user ? startSession(user.id, q) : null;
}

/**
 * Starts a session for the reader whose password this is. A browser the account knows has ten wrong tries of its own and is
 * never kept waiting by anyone else's. Every other browser shares the account's count: after ten wrong passwords in a row
 * each try waits, from 30 seconds doubling to an hour, and after a hundred no password is checked until another sign-in.
 * @param browser [string | undefined] this browser's known-browser token, when it has one
 * @return [Promise<string | null>] the token for this browser to keep, or null when the address is unknown, has no
 *   password, must wait, is stopped, or the password is wrong. The caller cannot tell which.
 */
export async function passwordSignIn(email: string, password: string, browser: string | undefined, q: Sql = sql): Promise<string | null> {
  const address = email.trim().toLowerCase();
  // A try is counted before the password is checked, in one statement, so tries sent at the same moment cannot each be
  // let through by a count none of them has raised yet.
  const [account] = browser ? await q<{ id: string }[]>`select id from reader.app_user where email = ${address}` : [];
  const [known] = browser && account ? await q<Candidate[]>`
    update reader.known_browser b set failed_sign_ins = b.failed_sign_ins + 1
    from reader.app_user u
    where b.user_id = u.id and b.token_hash = ${browserHash(account.id, browser)} and b.expires_at > now()
      and b.failed_sign_ins < ${KNOWN_BROWSER_WRONG} and u.email = ${address} and u.password_hash is not null
    returning u.id, u.password_hash as hash` : [];
  const [user] = known ? [known] : await q<Candidate[]>`
    update reader.app_user set
      failed_sign_ins = failed_sign_ins + 1,
      sign_in_paused_until = case when failed_sign_ins + 1 >= ${FREE_WRONG_PASSWORDS} then now() + make_interval(secs =>
        least(${LONGEST_WAIT_SECONDS}, ${FIRST_WAIT_SECONDS} * power(2, failed_sign_ins + 1 - ${FREE_WRONG_PASSWORDS}))) end
    where email = ${address} and password_hash is not null and failed_sign_ins < ${STOP_AFTER_WRONG}
      and (sign_in_paused_until is null or sign_in_paused_until < now())
    returning id, password_hash as hash`;
  if (!user || !(await passwordMatches(password, user.hash))) return null;
  if (known) await q`update reader.known_browser set failed_sign_ins = 0 where token_hash = ${browserHash(user.id, browser!)} and user_id = ${user.id}`;
  return startSession(user.id, q);
}

/**
 * Marks a browser as one this reader signs in on, for a year from now, with no wrong passwords against it.
 * @param token [string | undefined] the browser's known-browser token, when it already has one
 * @return [Promise<string>] the token for the browser to keep: the one it had, or a new one
 */
export async function rememberBrowser(userId: string, token: string | undefined, q: Sql = sql): Promise<string> {
  const kept = token ?? newToken();
  await q`insert into reader.known_browser (token_hash, user_id, expires_at)
          values (${browserHash(userId, kept)}, ${userId}, now() + make_interval(days => ${KNOWN_BROWSER_DAYS}))
          on conflict (token_hash, user_id) do update set failed_sign_ins = 0, expires_at = excluded.expires_at`;
  return kept;
}

/**
 * Starts a session for a reader who has just shown who they are, so their count of wrong passwords starts again.
 * @return [Promise<string>] the token for a browser to keep, for a new session of this reader
 */
export async function startSession(userId: string, q: Sql = sql): Promise<string> {
  const session = newToken();
  await q`insert into reader.session (token_hash, user_id, expires_at)
          values (${hashOf(session)}, ${userId}, now() + make_interval(days => ${SESSION_DAYS}))`;
  await q`update reader.app_user set failed_sign_ins = 0, sign_in_paused_until = null where id = ${userId}`;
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

/** Removes a reader and every row about them. Their sessions, known browsers, districts, follows and alerts go with the account row. */
export async function eraseUser(userId: string, q: Sql = sql): Promise<void> {
  await q`with gone as (delete from reader.app_user where id = ${userId} returning email)
          delete from reader.login_link where email in (select email from gone)`;
}
