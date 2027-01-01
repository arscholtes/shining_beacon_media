// What the front page's lead rule reads: the last 30 days of Congress's roll calls, new laws and published articles, each
// with its importance step from the record's view and the moment it happened.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { frontItems } from "../lib/db/front.ts";
import type { FrontItem } from "../lib/front.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

const NOW = new Date("2026-12-20T17:00:00Z");
const bill = { identifier: "H.R. 9000", title: "Made-up Records Release Act" };

/** A made-up veto override in both chambers, the law it made, one article about it, a draft, and a cloture vote. */
async function seedOverride(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.bill (id, body_id, identifier, title, law_number) values
    ('us-119-hr-9000', 'us-house', 'H.R. 9000', 'Made-up Records Release Act', null),
    ('us-119-hr-8000', 'us-house', 'H.R. 8000', 'A made-up bill from the autumn', null)`;
  await q`insert into public_record.bill_action (bill_id, date, description, action_code, source_system) values
    ('us-119-hr-9000', '2026-12-19', 'Signed by President.', '36000', 'Library of Congress'),
    ('us-119-hr-8000', '2026-10-01', 'Signed by President.', '36000', 'Library of Congress')`;
  await q`insert into public_record.vote_event (id, body_id, bill_id, date, time, roll_number, question, result, yea, nay, not_voting) values
    ('us-119-2-h-500', 'us-house', 'us-119-hr-9000', '2026-12-17', '10:00', 500,
     'Passage, Objections of the President To The Contrary Notwithstanding', 'Passed', 415, 5, 13),
    ('us-119-2-s-600', 'us-senate', 'us-119-hr-9000', '2026-12-17', '16:00', 600, 'On Overriding the Veto', 'Veto Overridden', 98, 1, 1),
    ('us-119-2-s-601', 'us-senate', null, '2026-12-18', '11:30', 601, 'On the Cloture Motion', 'Agreed to', 60, 38, 2),
    ('us-119-2-h-400', 'us-house', 'us-119-hr-8000', '2026-09-30', '12:00', 400, 'On Passage', 'Passed', 300, 100, 30)`;
  for (const [id, published] of [["us-119-2-s-600-wells", "2026-12-18"], ["us-119-2-s-600-bly", null]] as const) {
    await q`insert into editorial.media_item (id, kind, branch, title, dek, published)
      values (${id}, 'article', 'legislative', 'Made-up records bill becomes law', 'It is law without the President.', ${published})`;
    await q`insert into editorial.article (media_id, writer, vote_event_id, body, draft, sheet, edited_by, published_by)
      values (${id}, ${id.endsWith("wells") ? "wells" : "bly"}, 'us-119-2-s-600', 'Made-up.', ${q.json({})}, ${q.json({})}, null, 'A. Made-up Editor')`;
  }
}

const byKey = (items: FrontItem[]) => [...items].sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));

describe("what the lead rule reads", () => {
  test("is every roll call, new law and published article of the last 30 days, with its step and its moment", () => inRolledBackTransaction(async (tx) => {
    await seedOverride(tx);
    expect(byKey(await frontItems(NOW, tx))).toEqual([
      { kind: "article", id: "us-119-2-s-600-wells", billId: "us-119-hr-9000", voteId: "us-119-2-s-600", step: 4, at: "2026-12-18T05:00:00.000Z",
        headline: "Made-up records bill becomes law", summary: "It is law without the President.", writer: "wells", editor: null },
      { kind: "law", id: "us-119-hr-9000", billId: "us-119-hr-9000", step: 4, at: "2026-12-19T05:00:00.000Z", bill, lawNumber: null },
      { kind: "vote", id: "us-119-2-h-500", billId: "us-119-hr-9000", step: 4, at: "2026-12-17T15:00:00.000Z", chamber: "U.S. House",
        question: "Passage, Objections of the President To The Contrary Notwithstanding", result: "Passed", yea: 415, nay: 5,
        override: true, voteKind: "other", bill },
      { kind: "vote", id: "us-119-2-s-600", billId: "us-119-hr-9000", step: 4, at: "2026-12-17T21:00:00.000Z", chamber: "U.S. Senate",
        question: "On Overriding the Veto", result: "Veto Overridden", yea: 98, nay: 1, override: true, voteKind: "other", bill },
      { kind: "vote", id: "us-119-2-s-601", billId: null, step: 1, at: "2026-12-18T16:30:00.000Z", chamber: "U.S. Senate",
        question: "On the Cloture Motion", result: "Agreed to", yea: 60, nay: 38, override: false, voteKind: "cloture", bill: null },
    ]);
  }));

  test("finds a law the day it is signed, before it has a law number", () => inRolledBackTransaction(async (tx) => {
    await seedOverride(tx);
    const laws = (await frontItems(NOW, tx)).filter((i) => i.kind === "law");
    expect(laws.map((l) => l.id)).toEqual(["us-119-hr-9000"]);
  }));

  test("leaves out a draft, and anything from before the last 30 days", () => inRolledBackTransaction(async (tx) => {
    await seedOverride(tx);
    const ids = (await frontItems(NOW, tx)).map((i) => i.id);
    expect(ids).not.toContain("us-119-2-s-600-bly");
    expect(ids).not.toContain("us-119-2-h-400");
    expect(ids).not.toContain("us-119-hr-8000");
  }));
});
