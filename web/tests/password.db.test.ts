// Accounts with a password: creating one, signing in with it, and the waits after too many wrong guesses, which a browser
// the account has signed in on before is spared.
import { createHash } from "node:crypto";
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import {
  createAccount, eraseUser, FIRST_WAIT_SECONDS, FREE_WRONG_PASSWORDS, KNOWN_BROWSER_DAYS, KNOWN_BROWSER_WRONG, LONGEST_WAIT_SECONDS,
  passwordSignIn, redeemLink, rememberBrowser, requestLink, sessionFor, STOP_AFTER_WRONG,
} from "../lib/db/accounts.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

const READER = "reader@example.org";
const GOOD = "vexing-Cobalt-harbor-93";
const WRONG = "vexing-Cobalt-harbor-94";

describe("creating an account", () => {
  test("makes the account and signs its reader in", () => inRolledBackTransaction(async (tx) => {
    const session = await createAccount(" Reader@Example.org", GOOD, tx);
    expect(await sessionFor(session!, tx)).toMatchObject({ email: READER });
  }));

  test("keeps the password nowhere in the database", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    const [{ held }] = await tx<{ held: string }[]>`select string_agg(u::text, ' ') as held from reader.app_user u`;
    expect(held).toContain("scrypt$");
    expect(held).not.toContain(GOOD);
  }));

  test("is refused for an address that has an account, and leaves that account's password alone", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    expect(await createAccount("READER@example.org", WRONG, tx)).toBeNull();
    expect(await passwordSignIn(READER, WRONG, undefined, tx)).toBeNull();
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).not.toBeNull();
  }));

  test("is refused for an account made by a sign-in link, which stays without a password", () => inRolledBackTransaction(async (tx) => {
    await redeemLink(await requestLink(READER, tx), tx);
    expect(await createAccount(READER, GOOD, tx)).toBeNull();
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).toBeNull();
  }));
});

describe("signing in with a password", () => {
  test("starts a session for the right password", () => inRolledBackTransaction(async (tx) => {
    const made = await sessionFor((await createAccount(READER, GOOD, tx))!, tx);
    const session = await passwordSignIn("Reader@Example.org ", GOOD, undefined, tx);
    expect(await sessionFor(session!, tx)).toEqual(made);
  }));

  test("is refused the same way for a wrong password, an unknown address and an account with no password", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    await redeemLink(await requestLink("link-only@example.org", tx), tx);
    expect(await passwordSignIn(READER, WRONG, undefined, tx)).toBeNull();
    expect(await passwordSignIn("nobody@example.org", GOOD, undefined, tx)).toBeNull();
    expect(await passwordSignIn("link-only@example.org", "", undefined, tx)).toBeNull();
  }));

  test("after the tenth wrong password in a row, waits 30 seconds, then twice as long after each wrong one, up to an hour", () => inRolledBackTransaction(async (tx) => {
    expect([FREE_WRONG_PASSWORDS, FIRST_WAIT_SECONDS, LONGEST_WAIT_SECONDS]).toEqual([10, 30, 3600]);
    await createAccount(READER, GOOD, tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, undefined, tx);
    expect(await waiting(tx)).toBeNull();
    const waits: number[] = [];
    for (let tries = 0; tries < 9; tries++) {
      await passwordSignIn(READER, WRONG, undefined, tx);
      waits.push(Math.round((await waiting(tx))!));
      if (tries === 0) expect(await passwordSignIn(READER, GOOD, undefined, tx)).toBeNull();
      await waitOver(tx);
    }
    expect(waits).toEqual([30, 60, 120, 240, 480, 960, 1920, 3600, 3600]);
    expect(await wrongSoFar(tx)).toBe(18);
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).not.toBeNull();
  }), 60_000);

  test("stops at the hundredth wrong password in a row: from then on even the right one is refused", () => inRolledBackTransaction(async (tx) => {
    expect(STOP_AFTER_WRONG).toBe(100);
    await createAccount(READER, GOOD, tx);
    await tx`update reader.app_user set failed_sign_ins = 99`;
    expect(await wrongSoFar(tx)).toBe(99);
    await passwordSignIn(READER, WRONG, undefined, tx);
    expect(await wrongSoFar(tx)).toBe(100);
    await waitOver(tx);
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).toBeNull();
    expect(await wrongSoFar(tx)).toBe(100);
  }), 30_000);

  test("still checks the hundredth try", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    await tx`update reader.app_user set failed_sign_ins = 99`;
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).not.toBeNull();
    expect(await wrongSoFar(tx)).toBe(0);
  }), 30_000);

  test("is let in again by any other sign-in: a sign-in link clears the count", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    await stopped(tx);
    expect(await redeemLink(await requestLink(READER, tx), tx)).not.toBeNull();
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).not.toBeNull();
  }), 30_000);

  test("counts guesses sent all at once like guesses sent one after another: the eleventh is refused even when it is right", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    const burst = [...Array.from({ length: 10 }, () => WRONG), GOOD].map((password) => passwordSignIn(READER, password, undefined, tx));
    expect(await Promise.all(burst)).toEqual(Array.from({ length: 11 }, () => null));
  }), 30_000);

  test("forgets earlier wrong passwords once the right one is given", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, undefined, tx);
    await passwordSignIn(READER, GOOD, undefined, tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, undefined, tx);
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).not.toBeNull();
  }), 30_000);

  test("pauses one address and no other", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    await createAccount("other@example.org", GOOD, tx);
    for (let tries = 0; tries < 10; tries++) await passwordSignIn(READER, WRONG, undefined, tx);
    expect(await passwordSignIn("other@example.org", GOOD, undefined, tx)).not.toBeNull();
  }), 30_000);
});

describe("a browser the account has signed in on before", () => {
  test("signs in with the right password while every other browser is stopped", () => inRolledBackTransaction(async (tx) => {
    const browser = await knownTo(READER, tx);
    await stopped(tx);
    expect(await passwordSignIn(READER, GOOD, browser, tx)).not.toBeNull();
    expect(await wrongSoFar(tx)).toBe(0);
  }), 30_000);

  test("is never kept waiting by a stranger's wrong passwords", () => inRolledBackTransaction(async (tx) => {
    const browser = await knownTo(READER, tx);
    for (let tries = 0; tries < 10; tries++) await passwordSignIn(READER, WRONG, undefined, tx);
    expect(await waiting(tx)).not.toBeNull();
    expect(await passwordSignIn(READER, GOOD, browser, tx)).not.toBeNull();
  }), 30_000);

  test("forgets its own wrong passwords once the right one is given", () => inRolledBackTransaction(async (tx) => {
    const browser = await knownTo(READER, tx);
    await stopped(tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, browser, tx);
    expect(await passwordSignIn(READER, GOOD, browser, tx)).not.toBeNull();
    await stopped(tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, browser, tx);
    expect(await passwordSignIn(READER, GOOD, browser, tx)).not.toBeNull();
  }), 60_000);

  test("after ten wrong passwords of its own in a row, is treated like any other browser", () => inRolledBackTransaction(async (tx) => {
    expect(KNOWN_BROWSER_WRONG).toBe(10);
    const browser = await knownTo(READER, tx);
    await stopped(tx);
    for (let tries = 0; tries < 10; tries++) await passwordSignIn(READER, WRONG, browser, tx);
    expect(await passwordSignIn(READER, GOOD, browser, tx)).toBeNull();
  }), 30_000);

  test("is known only to the accounts that signed in on it", () => inRolledBackTransaction(async (tx) => {
    const browser = await knownTo(READER, tx);
    await createAccount("other@example.org", GOOD, tx);
    await stopped(tx);
    expect(await passwordSignIn("other@example.org", GOOD, browser, tx)).toBeNull();
    const other = await sessionFor((await passwordSignIn(READER, GOOD, browser, tx))!, tx);
    expect(other!.email).toBe(READER);
  }), 30_000);

  test("keeps one token for every account that signs in on it", () => inRolledBackTransaction(async (tx) => {
    const browser = await knownTo(READER, tx);
    const other = await sessionFor((await createAccount("other@example.org", GOOD, tx))!, tx);
    expect(await rememberBrowser(other!.userId, browser, tx)).toBe(browser);
    await stopped(tx);
    expect(await passwordSignIn("other@example.org", GOOD, browser, tx)).not.toBeNull();
  }), 30_000);

  test("leaves nothing that links two accounts signed in on it", () => inRolledBackTransaction(async (tx) => {
    const browser = await knownTo(READER, tx);
    const other = await sessionFor((await createAccount("other@example.org", GOOD, tx))!, tx);
    await rememberBrowser(other!.userId, browser, tx);
    const rows = await tx<{ token_hash: string }[]>`select token_hash from reader.known_browser`;
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.token_hash)).size).toBe(2);
  }), 30_000);

  test("stops being known a year after it last signed in", () => inRolledBackTransaction(async (tx) => {
    expect(KNOWN_BROWSER_DAYS).toBe(365);
    const browser = await knownTo(READER, tx);
    const [{ days }] = await tx<{ days: number }[]>`select extract(epoch from expires_at - now()) / 86400 as days from reader.known_browser`;
    expect(Number(days)).toBeCloseTo(365, 1);
    await tx`update reader.known_browser set expires_at = now() - interval '1 second'`;
    await stopped(tx);
    expect(await passwordSignIn(READER, GOOD, browser, tx)).toBeNull();
  }), 30_000);

  test("is kept as the hash of its account and its token, never the token", () => inRolledBackTransaction(async (tx) => {
    const browser = await knownTo(READER, tx);
    const [{ held, userId }] = await tx<{ held: string; userId: string }[]>`
      select b::text as held, b.user_id as "userId" from reader.known_browser b`;
    expect(held).toContain(createHash("sha256").update(`${userId}:${browser}`).digest("hex"));
    expect(held).not.toContain(createHash("sha256").update(browser).digest("hex"));
    expect(held).not.toContain(browser);
  }));
});

describe("deleting an account", () => {
  test("removes its password with it", () => inRolledBackTransaction(async (tx) => {
    const reader = await sessionFor((await createAccount(READER, GOOD, tx))!, tx);
    await eraseUser(reader!.userId, tx);
    const [{ held }] = await tx<{ held: number }[]>`select count(*)::int as held from reader.app_user`;
    expect(held).toBe(0);
    expect(await passwordSignIn(READER, GOOD, undefined, tx)).toBeNull();
  }));

  test("forgets every browser it signed in on", () => inRolledBackTransaction(async (tx) => {
    await knownTo(READER, tx);
    const [reader] = await tx<{ id: string }[]>`select id from reader.app_user`;
    await eraseUser(reader!.id, tx);
    const [{ held }] = await tx<{ held: number }[]>`select count(*)::int as held from reader.known_browser`;
    expect(held).toBe(0);
  }));
});

/** Makes an account with the password GOOD and signs it in on a new browser. @return that browser's token */
async function knownTo(email: string, tx: typeof sql): Promise<string> {
  const reader = await sessionFor((await createAccount(email, GOOD, tx))!, tx);
  return rememberBrowser(reader!.userId, undefined, tx);
}

/** Puts every account at the hundredth wrong password in a row, with no wait left to run. */
async function stopped(tx: typeof sql): Promise<void> {
  await tx`update reader.app_user set failed_sign_ins = ${STOP_AFTER_WRONG}, sign_in_paused_until = null`;
  expect(await wrongSoFar(tx)).toBe(STOP_AFTER_WRONG);
}

/** @return the seconds left before READER may try a password again, or null when it need not wait */
async function waiting(tx: typeof sql): Promise<number | null> {
  const [row] = await tx<{ seconds: number | null }[]>`
    select extract(epoch from sign_in_paused_until - now()) as seconds from reader.app_user where email = ${READER}`;
  return row!.seconds === null ? null : Number(row!.seconds);
}

/** Lets READER's wait run out. */
async function waitOver(tx: typeof sql): Promise<void> {
  await tx`update reader.app_user set sign_in_paused_until = now() - interval '1 second' where email = ${READER}`;
}

/** @return READER's count of wrong passwords in a row */
async function wrongSoFar(tx: typeof sql): Promise<number> {
  const [row] = await tx<{ failed: number }[]>`select failed_sign_ins as failed from reader.app_user where email = ${READER}`;
  return row!.failed;
}
