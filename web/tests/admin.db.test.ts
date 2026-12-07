// What the admin's front page reads from the store: the review queue's length, the store's size, and each source's last request.
import { afterAll, describe, expect, test } from "vitest";
import { reviewsWaiting, sourceHealth, storeBytes } from "../lib/db/admin.ts";
import { sql } from "../lib/db/client.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

describe("the admin's front page", () => {
  test("counts the review items nobody has decided, and no others", () => inRolledBackTransaction(async (tx) => {
    await tx`insert into editorial.review_item (kind, proposed, created_by, status, decided_by, decided_at) values
      ('stated_position', '{}', 'agent', 'pending', null, null), ('source_oddity', '{}', 'agent', 'pending', null, null),
      ('stated_position', '{}', 'agent', 'approved', 'An Editor', now()), ('stated_position', '{}', 'agent', 'rejected', 'An Editor', now())`;
    expect(await reviewsWaiting(tx)).toBe(2);
  }));

  test("gives the store's size in bytes", async () => {
    expect(await storeBytes()).toBeGreaterThan(0);
  });

  test("shows a source whose last request failed as failed, and one that recovered as working", () => inRolledBackTransaction(async (tx) => {
    await tx`insert into public_record.source (id, name) values ('s-down', 'Down source'), ('s-up', 'Up source'), ('s-never', 'Never asked')`;
    await tx`insert into public_record.fetch_log (source_id, url, requested_at, status, error) values
      ('s-down', 'https://example.org/a', now() - interval '2 hours', 200, null),
      ('s-down', 'https://example.org/a', now() - interval '1 hour', null, 'timed out'),
      ('s-up', 'https://example.org/b', now() - interval '2 hours', 503, null),
      ('s-up', 'https://example.org/b', now() - interval '1 hour', 304, null)`;
    const health = (await sourceHealth(tx)).filter((s) => s.id.startsWith("s-"));
    expect(health).toEqual([
      { id: "s-down", name: "Down source", lastRequested: expect.any(String), failed: true, error: "timed out" },
      { id: "s-up", name: "Up source", lastRequested: expect.any(String), failed: false, error: null },
    ]);
  }));

  test("shows an HTTP error as failed, with its status", () => inRolledBackTransaction(async (tx) => {
    await tx`insert into public_record.source (id, name) values ('s-503', 'Erroring source')`;
    await tx`insert into public_record.fetch_log (source_id, url, status) values ('s-503', 'https://example.org/c', 503)`;
    expect((await sourceHealth(tx)).find((s) => s.id === "s-503")).toMatchObject({ failed: true, error: "HTTP 503" });
  }));
});
