// The marker that lets a cached page show a signed-in reader's links: set with the session, gone with it, never secret.
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { eraseUser, sessionFor } from "../lib/db/accounts.ts";
import { sql } from "../lib/db/client.ts";
import { SESSION_DAYS } from "../lib/db/accounts.ts";
import { SESSION_COOKIE } from "../lib/viewer.ts";
import { signInWithPassword } from "../app/sign-in/actions.ts";
import { signUp } from "../app/sign-up/actions.ts";
import { deleteAccount, signOut } from "../app/you/actions.ts";

const SITE = "http://localhost:3210";
const { jar, Redirect } = vi.hoisted(() => {
  class Redirect extends Error {
    readonly to: string;
    constructor(to: string) {
      super(`redirect to ${to}`);
      this.to = to;
    }
  }
  return { jar: new Map<string, { value: string; maxAge?: number; httpOnly?: boolean }>(), Redirect };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options: { maxAge?: number; httpOnly?: boolean } = {}) => void jar.set(name, { value, maxAge: options.maxAge, httpOnly: options.httpOnly }),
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

const PASSWORD = "a long passphrase nobody would guess 72";
const EMAIL = "signed-in-marker@example.org";

afterEach(async () => {
  const session = await sessionFor(jar.get(SESSION_COOKIE)?.value);
  if (session) await eraseUser(session.userId);
  await sql`delete from reader.app_user where email = ${EMAIL}`;
  jar.clear();
});
afterAll(() => sql.end());

const form = (fields: Record<string, string>) => { const data = new FormData(); for (const [k, v] of Object.entries(fields)) data.set(k, v); return data; };
async function act(action: Promise<unknown>): Promise<void> {
  try { await action; } catch (error) { if (!(error instanceof Redirect)) throw error; }
}

describe("the signed-in marker", () => {
  test("is set beside the session, for as long, and the browser's scripts may read it", async () => {
    await act(signUp(form({ email: EMAIL, password: PASSWORD })));
    expect(jar.get("sbm_signed_in")).toEqual({ value: "1", maxAge: SESSION_DAYS * 86_400, httpOnly: false });
    expect(jar.get(SESSION_COOKIE)?.httpOnly).toBe(true);
  });

  test("goes when the reader signs out, and comes back when they sign in", async () => {
    await act(signUp(form({ email: EMAIL, password: PASSWORD })));
    const session = (await sessionFor(jar.get(SESSION_COOKIE)!.value))!;
    await act(signOut());
    expect(jar.has("sbm_signed_in")).toBe(false);
    await act(signInWithPassword(form({ email: EMAIL, password: PASSWORD })));
    expect(jar.get("sbm_signed_in")?.value).toBe("1");
    await act(signOut());
    await eraseUser(session.userId);
  });

  test("goes when the reader deletes their account", async () => {
    await act(signUp(form({ email: EMAIL, password: PASSWORD })));
    await act(deleteAccount());
    expect(jar.has("sbm_signed_in")).toBe(false);
    expect(jar.has(SESSION_COOKIE)).toBe(false);
  });
});
