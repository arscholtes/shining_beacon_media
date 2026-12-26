// What the On air pages read: a show's published episodes and the House's latest floor actions. The lineup itself is
// shows() in lib/db/record.ts.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { episodes, floorActions } from "../lib/db/onair.ts";
import { shows } from "../lib/db/record.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** Two shows after the six the schema lists, three episodes (two of one show), and three House floor actions over two days. */
async function seedOnAir(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into editorial.show (id, name, covers, slot, position) values
    ('show-a', 'Show A', 'One bill per episode', 'Tue 7 PM', 101), ('show-b', 'Show B', 'The courts', 'Fri noon', 102)`;
  // media_item.show holds the show's name, as SCHEMA.md and db/schema.sql say.
  await q`insert into editorial.media_item (id, kind, show, segment, branch, title, dek, published, url, youtube_id) values
    ('ep-1', 'episode', 'Show A', 'Bill Breakdown', 'legislative', 'First episode', 'What the first bill does', '2026-10-01', 'https://example.org/1', 'yt1'),
    ('ep-2', 'episode', 'Show A', null, 'legislative', 'Second episode', null, '2026-11-01', 'https://example.org/2', null),
    ('ar-1', 'article', 'Show A', null, 'legislative', 'An article', null, '2026-11-03', null, null),
    ('ep-3', 'episode', 'Show B', null, 'judicial', 'A court episode', null, '2026-11-02', null, null)`;
  await q`insert into public_record.source (id, name, url) values ('test-floor', 'Test floor', null)`;
  await q`insert into public_record.floor_action (body_id, source_action_id, acted_at, action_code, legis_num, bill_id, description, url, source_id) values
    ('us-house', 'f1', '2026-11-26T12:00:00', 'H11100', null, null, 'The House convened.', null, 'test-floor'),
    ('us-house', 'f2', '2026-11-27T12:02:25', 'H24800', null, null, 'The House received a communication.', null, 'test-floor'),
    ('us-house', 'f3', '2026-11-27T12:04:38', 'H61000', 'H.R. 5', null, 'The Speaker announced that the House do now adjourn.', 'https://example.org/f3', 'test-floor')`;
}

describe("the lineup", () => {
  test("says which shows have a published episode, a draft or an article not counting", () => inRolledBackTransaction(async (tx) => {
    await seedOnAir(tx);
    await tx`insert into editorial.show (id, name, covers, slot, position) values ('show-c', 'Show C', 'Nothing out yet', 'Sun 6 PM', 103)`;
    await tx`insert into editorial.media_item (id, kind, show, title, published) values
      ('ep-draft-c', 'episode', 'Show C', 'Not out yet', null), ('ar-c', 'article', 'Show C', 'An article', '2026-11-04')`;
    expect((await shows(tx)).filter((s) => s.id.startsWith("show-"))).toEqual([
      { id: "show-a", name: "Show A", covers: "One bill per episode", published: true },
      { id: "show-b", name: "Show B", covers: "The courts", published: true },
      { id: "show-c", name: "Show C", covers: "Nothing out yet", published: false },
    ]);
  }));
});

describe("a show's episodes", () => {
  test("are its published episodes, newest first, not its articles", () => inRolledBackTransaction(async (tx) => {
    await seedOnAir(tx);
    expect(await episodes("Show A", tx)).toEqual([
      { id: "ep-2", title: "Second episode", dek: null, segment: null, published: "2026-11-01", url: "https://example.org/2", youtubeId: null },
      { id: "ep-1", title: "First episode", dek: "What the first bill does", segment: "Bill Breakdown", published: "2026-10-01", url: "https://example.org/1", youtubeId: "yt1" },
    ]);
  }));

  test("never include a draft, an episode with no published date", () => inRolledBackTransaction(async (tx) => {
    await seedOnAir(tx);
    await tx`insert into editorial.media_item (id, kind, show, title, published) values ('ep-draft', 'episode', 'Show A', 'Not out yet', null)`;
    expect((await episodes("Show A", tx)).map((e) => e.id)).toEqual(["ep-2", "ep-1"]);
  }));

  test("are none for a show with nothing published", () => inRolledBackTransaction(async (tx) => {
    await seedOnAir(tx);
    expect(await episodes("Show Z", tx)).toEqual([]);
  }));
});

describe("the House's floor actions", () => {
  test("are the latest first, as the Clerk's feed gives them", () => inRolledBackTransaction(async (tx) => {
    await seedOnAir(tx);
    expect(await floorActions(2, tx)).toEqual([
      { actedAt: "2026-11-27T12:04:38", description: "The Speaker announced that the House do now adjourn.", legisNum: "H.R. 5", billId: null, url: "https://example.org/f3" },
      { actedAt: "2026-11-27T12:02:25", description: "The House received a communication.", legisNum: null, billId: null, url: null },
    ]);
  }));
});
