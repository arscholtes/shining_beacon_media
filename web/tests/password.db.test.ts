// Accounts with a password: creating one, signing in with it, and the pause after too many wrong guesses.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import {
  createAccount, eraseUser, MAX_FAILED_SIGN_INS, PAUSE_MINUTES, passwordSignIn, redeemLink, requestLink, sessionFor,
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
    expect(await passwordSignIn(READER, WRONG, tx)).toBeNull();
    expect(await passwordSignIn(READER, GOOD, tx)).not.toBeNull();
  }));

  test("is refused for an account made by a sign-in link, which stays without a password", () => inRolledBackTransaction(async (tx) => {
    await redeemLink(await requestLink(READER, tx), tx);
    expect(await createAccount(READER, GOOD, tx)).toBeNull();
    expect(await passwordSignIn(READER, GOOD, tx)).toBeNull();
  }));
});

describe("signing in with a password", () => {
  test("starts a session for the right password", () => inRolledBackTransaction(async (tx) => {
    const made = await sessionFor((await createAccount(READER, GOOD, tx))!, tx);
    const session = await passwordSignIn("Reader@Example.org ", GOOD, tx);
    expect(await sessionFor(session!, tx)).toEqual(made);
  }));

  test("is refused the same way for a wrong password, an unknown address and an account with no password", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    await redeemLink(await requestLink("link-only@example.org", tx), tx);
    expect(await passwordSignIn(READER, WRONG, tx)).toBeNull();
    expect(await passwordSignIn("nobody@example.org", GOOD, tx)).toBeNull();
    expect(await passwordSignIn("link-only@example.org", "", tx)).toBeNull();
  }));

  test("pauses for 15 minutes after the tenth wrong password, and refuses even the right one until then", () => inRolledBackTransaction(async (tx) => {
    expect([MAX_FAILED_SIGN_INS, PAUSE_MINUTES]).toEqual([10, 15]);
    await createAccount(READER, GOOD, tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, tx);
    const [before] = await tx<{ paused: boolean }[]>`select sign_in_paused_until is not null as paused from reader.app_user`;
    expect(before!.paused).toBe(false);
    await passwordSignIn(READER, WRONG, tx);
    const [{ minutes }] = await tx<{ minutes: number }[]>`select extract(epoch from sign_in_paused_until - now()) / 60 as minutes from reader.app_user`;
    expect(Number(minutes)).toBeCloseTo(15, 1);
    expect(await passwordSignIn(READER, GOOD, tx)).toBeNull();
    await tx`update reader.app_user set sign_in_paused_until = now() - interval '1 second'`;
    expect(await passwordSignIn(READER, GOOD, tx)).not.toBeNull();
  }), 30_000);

  test("counts guesses sent all at once like guesses sent one after another: the eleventh is refused even when it is right", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    const burst = [...Array.from({ length: 10 }, () => WRONG), GOOD].map((password) => passwordSignIn(READER, password, tx));
    expect(await Promise.all(burst)).toEqual(Array.from({ length: 11 }, () => null));
  }), 30_000);

  test("forgets earlier wrong passwords once the right one is given", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, tx);
    await passwordSignIn(READER, GOOD, tx);
    for (let tries = 0; tries < 9; tries++) await passwordSignIn(READER, WRONG, tx);
    expect(await passwordSignIn(READER, GOOD, tx)).not.toBeNull();
  }), 30_000);

  test("pauses one address and no other", () => inRolledBackTransaction(async (tx) => {
    await createAccount(READER, GOOD, tx);
    await createAccount("other@example.org", GOOD, tx);
    for (let tries = 0; tries < 10; tries++) await passwordSignIn(READER, WRONG, tx);
    expect(await passwordSignIn("other@example.org", GOOD, tx)).not.toBeNull();
  }), 30_000);
});

describe("deleting an account", () => {
  test("removes its password with it", () => inRolledBackTransaction(async (tx) => {
    const reader = await sessionFor((await createAccount(READER, GOOD, tx))!, tx);
    await eraseUser(reader!.userId, tx);
    const [{ held }] = await tx<{ held: number }[]>`select count(*)::int as held from reader.app_user`;
    expect(held).toBe(0);
    expect(await passwordSignIn(READER, GOOD, tx)).toBeNull();
  }));
});
