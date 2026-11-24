// Signing in: an emailed link that works once, and the session it starts.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { endSession, eraseUser, LINK_MINUTES, redeemLink, requestLink, SESSION_DAYS, sessionFor } from "../lib/db/accounts.ts";
import { saveLocation, setAlerts, setFollows } from "../lib/db/reader.ts";
import { inRolledBackTransaction, STATEHOUSE } from "./helpers/db.ts";

afterAll(() => sql.end());

describe("a sign-in link", () => {
  test("signs its reader in once, and fails the second time", () => inRolledBackTransaction(async (tx) => {
    const link = await requestLink("Reader@Example.org ", tx);
    const session = await redeemLink(link, tx);
    expect(await sessionFor(session!, tx)).toMatchObject({ email: "reader@example.org" });
    expect(await redeemLink(link, tx)).toBeNull();
  }));

  test("lasts 15 minutes and fails after them", () => inRolledBackTransaction(async (tx) => {
    expect(LINK_MINUTES).toBe(15);
    const link = await requestLink("reader@example.org", tx);
    const [{ minutes }] = await tx<{ minutes: number }[]>`select extract(epoch from expires_at - now()) / 60 as minutes from reader.login_link`;
    expect(Number(minutes)).toBeCloseTo(15, 1);
    await tx`update reader.login_link set expires_at = now() - interval '1 second'`;
    expect(await redeemLink(link, tx)).toBeNull();
  }));

  test("and the session it starts are nowhere in the database as issued", () => inRolledBackTransaction(async (tx) => {
    const link = await requestLink("reader@example.org", tx);
    const session = await redeemLink(link, tx);
    const [{ held }] = await tx<{ held: string }[]>`select (select string_agg(l::text, ' ') from reader.login_link l) || (select string_agg(s::text, ' ') from reader.session s) as held`;
    expect(held).not.toContain(link);
    expect(held).not.toContain(session);
  }));

  test("signs the same reader in again from a second link", () => inRolledBackTransaction(async (tx) => {
    const first = await sessionFor((await redeemLink(await requestLink("reader@example.org", tx), tx))!, tx);
    const second = await sessionFor((await redeemLink(await requestLink("reader@example.org", tx), tx))!, tx);
    expect(second!.userId).toBe(first!.userId);
  }));

  test("that was never issued signs nobody in", () => inRolledBackTransaction(async (tx) => {
    expect(await redeemLink("not-a-link", tx)).toBeNull();
  }));
});

describe("a session", () => {
  test("lasts 30 days", () => inRolledBackTransaction(async (tx) => {
    expect(SESSION_DAYS).toBe(30);
    const session = await redeemLink(await requestLink("reader@example.org", tx), tx);
    await tx`update reader.session set expires_at = now() - interval '1 second'`;
    expect(await sessionFor(session!, tx)).toBeNull();
  }));

  test("ends when the reader signs out", () => inRolledBackTransaction(async (tx) => {
    const session = await redeemLink(await requestLink("reader@example.org", tx), tx);
    await endSession(session!, tx);
    expect(await sessionFor(session!, tx)).toBeNull();
  }));

  test("is not found without a token", () => inRolledBackTransaction(async (tx) => {
    expect(await sessionFor(undefined, tx)).toBeNull();
  }));
});

describe("deleting an account", () => {
  test("removes every row that mentions the reader, and nobody else's", () => inRolledBackTransaction(async (tx) => {
    const gone = (await sessionFor((await redeemLink(await requestLink("gone@example.org", tx), tx))!, tx))!;
    const kept = (await sessionFor((await redeemLink(await requestLink("kept@example.org", tx), tx))!, tx))!;
    await requestLink("gone@example.org", tx);
    for (const reader of [gone, kept]) {
      await saveLocation(reader.userId, STATEHOUSE, tx);
      await setFollows(reader.userId, "person", ["p-rep"], tx);
      await setAlerts(reader.userId, ["rep_voted"], tx);
    }

    await eraseUser(gone.userId, tx);

    const tables = ["app_user", "login_link", "session", "user_location", "follow", "alert_pref"];
    for (const table of tables) {
      const rows = await tx.unsafe<{ row: string }[]>(`select t::text as row from reader.${table} t`);
      const text = rows.map((r) => r.row).join(" ");
      expect(text, table).not.toContain(gone.userId);
      expect(text, table).not.toContain("gone@example.org");
      if (table !== "login_link") expect(text, table).toMatch(new RegExp(`${kept.userId}|kept@example.org`));
    }
  }));
});
