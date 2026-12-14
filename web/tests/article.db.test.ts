// What an article's page and cards read: a published article with its source list and fact sheet, and the published
// articles about a bill, a roll call or a member. A draft is never among them.
import { afterAll, describe, expect, test } from "vitest";
import { articlePage, articlesAbout, latestArticles, withdrawnArticle } from "../lib/db/article.ts";
import { sql } from "../lib/db/client.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

const SHEET = { story: { kind: "roll_call", id: "us-119-2-h-10" },
  facts: [{ id: "result", label: "The result, in the source's word", value: "Passed", source: "https://example.org/roll010.xml" }],
  people: [{ name: "Rita Rep", party: "Democrat", place: "IN-7", answer: "Yea" }] };
const SOURCES = [{ says: "It passed", fact: "result" }];

/** Two published articles and one draft about the same made-up roll call; the newer published one was edited. */
async function seedArticles(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.bill (id, body_id, identifier, title) values ('us-119-hr-1', 'us-house', 'H.R. 1', 'A made-up bill')`;
  await q`insert into public_record.vote_event (id, body_id, bill_id, date, roll_number, question, result, yea, nay, not_voting) values
    ('us-119-2-h-10', 'us-house', 'us-119-hr-1', '2026-09-01', 10, 'On Passage', 'Passed', 370, 48, 14)`;
  const rows = [
    ["us-119-2-h-10-franklin", "franklin", "A made-up bill passes", "It was not close.", "2026-09-02", null, "A. Made-up Editor"],
    ["us-119-2-h-10-twain", "twain", "The House says yes", "A made-up count.", "2026-09-03", "B. Made-up Editor", "B. Made-up Editor"],
    ["us-119-2-h-10-bly", "bly", "A draft nobody has published", "Still waiting.", null, null, null],
  ] as const;
  for (const [id, writer, headline, summary, published, editedBy, publishedBy] of rows) {
    await q`insert into editorial.media_item (id, kind, branch, title, dek, published) values (${id}, 'article', 'legislative', ${headline}, ${summary}, ${published})`;
    await q`insert into editorial.article (media_id, writer, vote_event_id, body, draft, sheet, edited_by, published_by) values
      (${id}, ${writer}, 'us-119-2-h-10', ${"First paragraph.\n\nSecond paragraph."},
       ${JSON.stringify({ writer, headline, summary, body: "First paragraph.\n\nSecond paragraph.", sources: SOURCES })}::jsonb, ${JSON.stringify(SHEET)}::jsonb, ${editedBy}, ${publishedBy})`;
    await q`insert into editorial.media_link (media_id, entity_type, entity_id) values
      (${id}, 'vote_event', 'us-119-2-h-10'), (${id}, 'bill', 'us-119-hr-1'), (${id}, 'person', 'p-rep')`;
  }
}

describe("an article's page", () => {
  test("gives a published article with its label's parts, its source list and its fact sheet", () => inRolledBackTransaction(async (tx) => {
    await seedArticles(tx);
    expect(await articlePage("us-119-2-h-10-twain", tx)).toEqual({
      id: "us-119-2-h-10-twain", writer: "twain", headline: "The House says yes", summary: "A made-up count.",
      body: "First paragraph.\n\nSecond paragraph.", editor: "B. Made-up Editor", published: "2026-09-03", sources: SOURCES, sheet: SHEET });
  }));

  test("does not exist for a draft, or for an id that is not an article", () => inRolledBackTransaction(async (tx) => {
    await seedArticles(tx);
    expect((await tx`select 1 from editorial.article where media_id = 'us-119-2-h-10-bly'`).length).toBe(1);
    expect(await articlePage("us-119-2-h-10-bly", tx)).toBeNull();
    expect(await articlePage("no-such-article", tx)).toBeNull();
  }));
});

describe("the articles about something", () => {
  test.each([["bill", "us-119-hr-1"], ["vote_event", "us-119-2-h-10"], ["person", "p-rep"]] as const)(
    "about a %s are the published ones, newest first, as cards", (kind, id) => inRolledBackTransaction(async (tx) => {
      await seedArticles(tx);
      expect(await articlesAbout(kind, id, tx)).toEqual([
        { id: "us-119-2-h-10-twain", writer: "twain", headline: "The House says yes", summary: "A made-up count.", editor: "B. Made-up Editor", published: "2026-09-03" },
        { id: "us-119-2-h-10-franklin", writer: "franklin", headline: "A made-up bill passes", summary: "It was not close.", editor: null, published: "2026-09-02" }]);
    }));

  test("are none for something no article is about", () => inRolledBackTransaction(async (tx) => {
    await seedArticles(tx);
    expect(await articlesAbout("person", "p-sen1", tx)).toEqual([]);
  }));
});

describe("the newest articles", () => {
  test("are the published ones, newest first, up to the number asked for", () => inRolledBackTransaction(async (tx) => {
    await seedArticles(tx);
    expect((await latestArticles(5, tx)).map((a) => a.id)).toEqual(["us-119-2-h-10-twain", "us-119-2-h-10-franklin"]);
    expect((await latestArticles(1, tx)).map((a) => a.id)).toEqual(["us-119-2-h-10-twain"]);
  }));
});

/** The seeded articles, with the older published one withdrawn. */
async function seedWithdrawn(q: typeof sql): Promise<void> {
  await seedArticles(q);
  await q`update editorial.article set withdrawn_at = '2026-09-04T15:00:00Z', withdrawn_by = 'A. Made-up Editor',
    withdrawn_reason = 'It gave the wrong count.' where media_id = 'us-119-2-h-10-franklin'`;
}

describe("a withdrawn article", () => {
  test("has no article page, and is in no list of articles", () => inRolledBackTransaction(async (tx) => {
    await seedWithdrawn(tx);
    expect((await tx`select 1 from editorial.article where media_id = 'us-119-2-h-10-franklin' and withdrawn_at is not null`).length).toBe(1);
    expect(await articlePage("us-119-2-h-10-franklin", tx)).toBeNull();
    expect((await articlesAbout("bill", "us-119-hr-1", tx)).map((a) => a.id)).toEqual(["us-119-2-h-10-twain"]);
    expect((await latestArticles(5, tx)).map((a) => a.id)).toEqual(["us-119-2-h-10-twain"]);
  }));

  test("says when it was withdrawn and why, and nothing else of the article", () => inRolledBackTransaction(async (tx) => {
    await seedWithdrawn(tx);
    expect(await withdrawnArticle("us-119-2-h-10-franklin", tx)).toEqual({ withdrawn: "2026-09-04", reason: "It gave the wrong count." });
  }));

  test("is none for an article still up, a draft, or an id that is not an article", () => inRolledBackTransaction(async (tx) => {
    await seedWithdrawn(tx);
    for (const id of ["us-119-2-h-10-twain", "us-119-2-h-10-bly", "no-such-article"]) expect(await withdrawnArticle(id, tx)).toBeNull();
  }));
});
