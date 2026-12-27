// The passkey window: which sign-ins offer it, and how a browser stops it. The sign-in actions run against the test
// database; only Next's request pieces (cookies, the Host header, redirects) are stood in for.
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { createAccount, eraseUser, requestLink, sessionFor } from "../lib/db/accounts.ts";
import { sql } from "../lib/db/client.ts";
import { finishRegistration, registrationOptions } from "../lib/passkey.ts";
import { NO_OFFER_COOKIE, OFFER_COOKIE, SESSION_COOKIE, endPasskeyOffer, passkeyOfferFor } from "../lib/viewer.ts";
import { passkeySignInOptions, signInWithPassword, signInWithPasskey, useLink } from "../app/sign-in/actions.ts";
import { signUp } from "../app/sign-up/actions.ts";
import { deleteAccount, signOut } from "../app/you/actions.ts";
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

describe("the passkey window is offered", () => {
  test("after a password sign-in, once, for ten minutes", async () => {
    await account("offer-password@example.org");
    expect(await landsOn(signInWithPassword(form({ email: "offer-password@example.org", password: PASSWORD })))).toBe("/start");
    expect(jar.get(OFFER_COOKIE)?.maxAge).toBe(600);
    expect(await passkeyOfferFor()).toBe("offer-password@example.org");
  });

  test("after a sign-in link", async () => {
    await account("offer-link@example.org");
    const token = await requestLink("offer-link@example.org");
    expect(await landsOn(useLink(form({ token })))).toBe("/start");
    expect(await passkeyOfferFor()).toBe("offer-link@example.org");
  });

  test("after a sign-up", async () => {
    expect(await landsOn(signUp(form({ email: "offer-signup@example.org", password: PASSWORD })))).toBe("/start");
    made.push((await sessionFor(jar.get(SESSION_COOKIE)?.value))!);
    expect(await passkeyOfferFor()).toBe("offer-signup@example.org");
  });

  test("not after a passkey sign-in", async () => {
    const reader = await account("offer-passkey@example.org");
    const device = new Device();
    const { challenge: asked } = await registrationOptions(reader);
    expect(await finishRegistration(reader.userId, device.registration(asked))).toBe(true);
    const { challenge } = await passkeySignInOptions();
    expect(await landsOn(signInWithPasskey(device.assertion(challenge)))).toBe("/start");
    expect(jar.has(SESSION_COOKIE)).toBe(true);
    expect(await passkeyOfferFor()).toBeNull();
  });

  test("not to a browser that asked not to be asked again", async () => {
    await account("offer-stopped@example.org");
    jar.set(NO_OFFER_COOKIE, { value: "1" });
    expect(await landsOn(signInWithPassword(form({ email: "offer-stopped@example.org", password: PASSWORD })))).toBe("/start");
    expect(jar.has(OFFER_COOKIE)).toBe(false);
    expect(await passkeyOfferFor()).toBeNull();
  });

  test("not to a browser nobody is signed in on", async () => {
    jar.set(OFFER_COOKIE, { value: "1" });
    expect(await passkeyOfferFor()).toBeNull();
  });

  test("not to the next reader on a browser after the last one signs out", async () => {
    await account("offer-signed-out@example.org");
    await landsOn(signInWithPassword(form({ email: "offer-signed-out@example.org", password: PASSWORD })));
    expect(await landsOn(signOut())).toBe("/");
    await signInWithNewPasskey("offer-after-sign-out@example.org");
    expect(await passkeyOfferFor()).toBeNull();
  });

  test("not to the next reader on a browser after the last one deletes their account", async () => {
    await account("offer-deleted@example.org");
    await landsOn(signInWithPassword(form({ email: "offer-deleted@example.org", password: PASSWORD })));
    expect(await landsOn(deleteAccount())).toBe("/sign-in");
    await signInWithNewPasskey("offer-after-delete@example.org");
    expect(await passkeyOfferFor()).toBeNull();
  });
});

/** Makes an account with a passkey on a new device, then signs this browser in with that passkey. */
async function signInWithNewPasskey(email: string) {
  const reader = await account(email);
  const device = new Device();
  const { challenge: asked } = await registrationOptions(reader);
  expect(await finishRegistration(reader.userId, device.registration(asked))).toBe(true);
  const { challenge } = await passkeySignInOptions();
  expect(await landsOn(signInWithPasskey(device.assertion(challenge)))).toBe("/start");
}

describe("closing the window", () => {
  test("uses the offer up, so a reload does not bring it back", async () => {
    jar.set(OFFER_COOKIE, { value: "1" });
    await endPasskeyOffer(false);
    expect(jar.has(OFFER_COOKIE)).toBe(false);
    expect(jar.has(NO_OFFER_COOKIE)).toBe(false);
  });

  test("with the box ticked, stops it on this browser for a year", async () => {
    jar.set(OFFER_COOKIE, { value: "1" });
    await endPasskeyOffer(true);
    expect(jar.has(OFFER_COOKIE)).toBe(false);
    expect(jar.get(NO_OFFER_COOKIE)?.maxAge).toBe(365 * 86_400);
  });
});
