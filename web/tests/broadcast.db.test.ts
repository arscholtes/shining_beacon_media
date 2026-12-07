// What the broadcast graphics read: one episode, with its show's rundown, its sources and its key facts, in rundown order.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { episodeForBroadcast, savedCopy, savedDocument } from "../lib/db/broadcast.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

async function seedEpisode(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.bill (id, body_id, session, identifier, title) values ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'The Example Act')`;
  await q`insert into editorial.media_item (id, kind, show, branch, title) values ('yon-test', 'episode', 'Yea or Nay', 'legislative', 'The Example Act')`;
  await q`insert into editorial.episode (media_id, show_id, edition, bill_id, question, hook, stake, ticker) values
    ('yon-test', 'yea-or-nay', 'house', 'us-119-hr-1', 'Should the House pass H.R. 1?', 'A TEST HOOK HERE', 'What it would change', 'A ticker line')`;
  await q`insert into editorial.episode_source (media_id, position, segment, publisher, title, url, dated) values
    ('yon-test', 1, 'The Ledger', 'Congressional Budget Office', 'Cost estimate', 'https://example.org/cbo', null),
    ('yon-test', 2, 'Bill Breakdown', 'GovInfo', 'Bill text', 'https://example.org/text', '2026-11-24')`;
  await q`insert into editorial.episode_fact (media_id, position, segment, text, source_position) values
    ('yon-test', 1, 'The Ledger', 'It costs nothing, by the estimate.', 1), ('yon-test', 2, 'Bill Breakdown', 'It takes effect in 180 days.', 2)`;
}

describe("an episode for the broadcast graphics", () => {
  test("is its words, its show's rundown, and its sources and key facts in rundown order", () => inRolledBackTransaction(async (tx) => {
    await seedEpisode(tx);
    expect(await episodeForBroadcast("yon-test", tx)).toEqual({
      id: "yon-test", title: "The Example Act", published: null, edition: "house", billIdentifier: "H.R. 1",
      question: "Should the House pass H.R. 1?", hook: "A TEST HOOK HERE", stake: "What it would change", ticker: "A ticker line",
      segments: ["The Question", "Bill Breakdown", "The Ledger", "For & Against", "Where They Stand", "Your Call"],
      sources: [
        { segment: "Bill Breakdown", publisher: "GovInfo", title: "Bill text", url: "https://example.org/text", dated: "2026-11-24" },
        { segment: "The Ledger", publisher: "Congressional Budget Office", title: "Cost estimate", url: "https://example.org/cbo", dated: null },
      ],
      facts: [
        { segment: "Bill Breakdown", text: "It takes effect in 180 days.", publisher: "GovInfo", title: "Bill text", url: "https://example.org/text" },
        { segment: "The Ledger", text: "It costs nothing, by the estimate.", publisher: "Congressional Budget Office", title: "Cost estimate", url: "https://example.org/cbo" },
      ],
    });
  }));

  test("is null for an episode that does not exist", () => inRolledBackTransaction(async (tx) => {
    await seedEpisode(tx);
    expect(await episodeForBroadcast("nope", tx)).toBeNull();
  }));
});

describe("an episode's saved documents", () => {
  test("a segment's on-air document is its first source we hold a saved copy of; only such a copy is ever served", () => inRolledBackTransaction(async (tx) => {
    await seedEpisode(tx);
    await tx`insert into public_record.source (id, name, url) values ('test-docs', 'Test documents', 'https://example.org')`;
    const [text] = await tx<{ id: string }[]>`insert into public_record.fetch_log (source_id, url, status, archive_path)
      values ('test-docs', 'https://example.org/text', 200, '/a/text.pdf') returning id`;
    const [bulk] = await tx<{ id: string }[]>`insert into public_record.fetch_log (source_id, url, status, archive_path)
      values ('test-docs', 'https://example.org/bulk.zip', 200, '/a/bulk.zip') returning id`;

    expect(await savedDocument("yon-test", "Bill Breakdown", tx)).toEqual({
      fetchId: Number(text!.id), publisher: "GovInfo", title: "Bill text", url: "https://example.org/text", dated: "2026-11-24",
    });
    expect(await savedDocument("yon-test", "The Ledger", tx)).toBeNull();
    expect(await savedCopy(Number(text!.id), tx)).toBe("/a/text.pdf");
    expect(await savedCopy(Number(bulk!.id), tx)).toBeNull();
  }));
});
