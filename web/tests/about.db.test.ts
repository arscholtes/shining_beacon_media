// What the About and Sources pages read: each source with what it gave us and when we last fetched it, and the corrections
// log.
import { afterAll, describe, expect, test } from "vitest";
import { corrections, sourceSummaries } from "../lib/db/about.ts";
import { sql } from "../lib/db/client.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** Two sources, one with bills and roll calls and three fetches, one never fetched; and two corrections. */
async function seedAbout(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.source (id, name, url, license) values
    ('src-a', 'Alpha source', 'https://example.org/a', 'public domain'), ('src-b', 'Beta source', null, null)`;
  await q`insert into public_record.bill (id, body_id, session, identifier, title, source_id) values
    ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'One', 'src-a'), ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'Two', 'src-a')`;
  await q`insert into public_record.vote_event (id, body_id, congress, date, question, source_id) values
    ('us-119-1-h-1', 'us-house', 119, '2025-01-09', 'On Passage', 'src-a')`;
  await q`insert into public_record.fetch_log (source_id, url, requested_at, status) values
    ('src-a', 'https://example.org/a/1', '2026-11-27T10:00:00Z', 200), ('src-a', 'https://example.org/a/2', '2026-11-29T08:00:00Z', 304),
    ('src-a', 'https://example.org/a/3', '2026-11-28T08:00:00Z', 200)`;
  await q`insert into editorial.correction (entity_type, entity_id, was, now_is, created_by, published_at) values
    ('bill', 'us-119-hr-1', 'Said it passed in March', 'It passed in April', 'An Editor', '2026-11-01T12:00:00Z'),
    ('person', 'p-rep', 'Wrong district', 'IN-7', 'An Editor', '2026-11-20T12:00:00Z')`;
}

describe("the sources", () => {
  test("are each source we load, by name, with how many requests we made, the last day we fetched it, and what it gave us", () => inRolledBackTransaction(async (tx) => {
    await seedAbout(tx);
    const mine = (await sourceSummaries(tx)).filter((s) => s.id.startsWith("src-"));
    expect(mine).toEqual([
      { id: "src-a", name: "Alpha source", url: "https://example.org/a", license: "public domain", requests: 3, lastFetched: "2026-11-29",
        records: [{ table: "bill", count: 2 }, { table: "vote_event", count: 1 }] },
      { id: "src-b", name: "Beta source", url: null, license: null, requests: 0, lastFetched: null, records: [] },
    ]);
  }));
});

describe("the corrections log", () => {
  test("is every correction, newest first", () => inRolledBackTransaction(async (tx) => {
    await seedAbout(tx);
    expect((await corrections(10, tx)).map((c) => [c.entityId, c.was, c.nowIs, c.published])).toEqual([
      ["p-rep", "Wrong district", "IN-7", "2026-11-20"], ["us-119-hr-1", "Said it passed in March", "It passed in April", "2026-11-01"],
    ]);
  }));
});
