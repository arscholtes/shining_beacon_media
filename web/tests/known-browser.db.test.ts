// A known browser: every sign-in marks the browser as one its reader uses, and that browser keeps signing in by password
// while strangers' guesses have stopped every other one. The actions run against the test database; only Next's request
// pieces (cookies, the Host header, redirects) are stood in for.
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { createAccount, eraseUser, requestLink, sessionFor, STOP_AFTER_WRONG } from "../lib/db/accounts.ts";
import { sql } from "../lib/db/client.ts";
import { finishRegistration, registrationOptions } from "../lib/passkey.ts";
import { BROWSER_COOKIE, SESSION_COOKIE } from "../lib/viewer.ts";
import { passkeySignInOptions, signInWithPasskey, signInWithPassword, useLink } from "../app/sign-in/actions.ts";
import { signUp } from "../app/sign-up/actions.ts";
import { signOut } from "../app/you/actions.ts";
import { Device, SITE } from "./helpers/passkey-device.ts";

const { jar, Redirect } = vi.hoisted(() => {
  class Redirect extends Error {
    readonly to: string;
    constructor(to: string) {
      super(`redirect to ${to}`);
      this.to = to;
    }
  }
  return { jar: new Map<string, { value: string; maxAge?: number }>(), Redirect };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options: { maxAge?: number } = {}) => void jar.set(name, { value, maxAge: options.maxAge }),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ host: new URL(SITE).host }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Redirect(to); },
  notFound: () => { throw new Error("not found"); },
}));

vi.stubEnv("SITE_URL", SITE);
vi.stubEnv("ADMIN_URL", "http://admin.localhost:3210");
vi.stubEnv("ADMIN_STAFF", "");

const PASSWORD = "a long passphrase nobody would guess 71";
const made: { userId: string; email: string }[] = [];

afterEach(async () => {
  jar.clear();
  for (const { userId, email } of made.splice(0)) {
    await eraseUser(userId);
    await sql`delete from reader.login_link where email = ${email}`;
  }
});
afterAll(() => sql.end());

/** An account made the way sign-up makes one, removed after the test. */
async function account(email: string) {
  const reader = (await sessionFor((await createAccount(email, PASSWORD))!))!;
  made.push(reader);
  return reader;
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

/** @return where the action sent the browser */
async function landsOn(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    if (error instanceof Redirect) return error.to;
    throw error;
  }
  throw new Error("the action did not redirect");
}

/** Puts the account at the hundredth wrong password in a row, so only a browser it knows may sign in by password. */
async function stop(email: string): Promise<void> {
  const [row] = await sql<{ failed: number }[]>`
    update reader.app_user set failed_sign_ins = ${STOP_AFTER_WRONG}, sign_in_paused_until = null where email = ${email}
    returning failed_sign_ins as failed`;
  expect(row!.failed).toBe(STOP_AFTER_WRONG);
}

/** @return how many accounts know this browser by its cookie, each storing the hash of its own id with the cookie */
async function accountsKnowing(): Promise<number> {
  const token = jar.get(BROWSER_COOKIE)?.value;
  expect(token).toBeTruthy();
  const [{ held }] = await sql<{ held: number }[]>`
    select count(*)::int as held from reader.known_browser
    where token_hash = encode(sha256(convert_to(user_id::text || ':' || ${token!}::text, 'UTF8')), 'hex') and expires_at > now()`;
  return held;
}

const signInByPassword = (email: string) => landsOn(signInWithPassword(form({ email, password: PASSWORD })));

describe("a browser becomes known to its reader", () => {
  test("by signing in with a password, for a year", async () => {
    await account("known-password@example.org");
    expect(await signInByPassword("known-password@example.org")).toBe("/start");
    expect(jar.get(BROWSER_COOKIE)?.maxAge).toBe(365 * 86_400);
    expect(await accountsKnowing()).toBe(1);
  });

  test("by signing up", async () => {
    expect(await landsOn(signUp(form({ email: "known-signup@example.org", password: PASSWORD })))).toBe("/start");
    made.push((await sessionFor(jar.get(SESSION_COOKIE)?.value))!);
    expect(await accountsKnowing()).toBe(1);
  });

  test("by a sign-in link", async () => {
    await account("known-link@example.org");
    expect(await landsOn(useLink(form({ token: await requestLink("known-link@example.org") })))).toBe("/start");
    expect(await accountsKnowing()).toBe(1);
  });

  test("by a passkey", async () => {
    const reader = await account("known-passkey@example.org");
    const device = new Device();
    const { challenge: asked } = await registrationOptions(reader);
    expect(await finishRegistration(reader.userId, device.registration(asked))).toBe(true);
    const { challenge } = await passkeySignInOptions();
    expect(await landsOn(signInWithPasskey(device.assertion(challenge)))).toBe("/start");
    expect(await accountsKnowing()).toBe(1);
  });

  test("keeping one cookie for every reader who signs in on it", async () => {
    await account("known-first@example.org");
    await account("known-second@example.org");
    await signInByPassword("known-first@example.org");
    const first = jar.get(BROWSER_COOKIE)!.value;
    await landsOn(signOut());
    await signInByPassword("known-second@example.org");
    expect(jar.get(BROWSER_COOKIE)!.value).toBe(first);
    expect(await accountsKnowing()).toBe(2);
  });
});

describe("while strangers' guesses have stopped an account", () => {
  test("a browser its reader signed in on, and signed out of, still signs in by password", async () => {
    await account("stopped-known@example.org");
    await signInByPassword("stopped-known@example.org");
    expect(await landsOn(signOut())).toBe("/");
    await stop("stopped-known@example.org");
    expect(await signInByPassword("stopped-known@example.org")).toBe("/start");
  });

  test("any other browser is refused with the message a wrong password gets", async () => {
    await account("stopped-new@example.org");
    await stop("stopped-new@example.org");
    expect(await signInByPassword("stopped-new@example.org")).toBe("/sign-in?refused=1");
  });

  test("a passkey sign-in lets every browser try a password again", async () => {
    const reader = await account("stopped-passkey@example.org");
    const device = new Device();
    const { challenge: asked } = await registrationOptions(reader);
    expect(await finishRegistration(reader.userId, device.registration(asked))).toBe(true);
    await stop("stopped-passkey@example.org");
    const { challenge } = await passkeySignInOptions();
    expect(await landsOn(signInWithPasskey(device.assertion(challenge)))).toBe("/start");
    jar.clear();
    expect(await signInByPassword("stopped-passkey@example.org")).toBe("/start");
  });
});
