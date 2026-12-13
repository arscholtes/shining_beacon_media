// What the Congressional Wiki reads: every Congress that has begun with what the record holds for it, one Congress's
// members and roll calls, the roll calls taken on a day of the year, and an entry an editor has reviewed.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { congresses, congressMembers, congressPage, congressRollCalls, onThisDay, wikiEntry } from "../lib/db/wiki.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** Three Congresses (one not begun), members of the 29th and 119th, bills, roll calls on two November 29ths, and two
 * wiki entries, one not reviewed. */
async function seedWiki(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.congress (number, start_date, end_date) values
    (29, '1845-03-04', '1847-03-03'), (119, '2025-01-03', '2027-01-03'), (120, '2027-01-03', '2029-01-03')`;
  await q`insert into public_record.person (id, name) values ('p-whig', 'Wanda Whig')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date) values
    ('p-whig', 'us-house', 'Representative', 'ocd-division/country:us/state:in/cd:5', '5', 'Whig', '1845-03-04', '1847-03-03')`;
  await q`insert into public_record.term_congress (term_id, congress)
    select id, 29 from public_record.term where person_id = 'p-whig'
    union all select id, 119 from public_record.term where person_id in ('p-rep', 'p-other', 'p-sen1', 'p-sen2') and body_id in ('us-house', 'us-senate')`;
  await q`insert into public_record.bill (id, body_id, session, identifier, title, short_title) values
    ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A bill', null), ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'Another', 'Another as Introduced Act')`;
  await q`insert into public_record.source (id, name, url) values ('test-votes', 'Test roll calls', null)`;
  await q`insert into public_record.vote_event (id, body_id, congress, session, date, roll_number, question, result, source_id) values
    ('us-29-h-v30', 'us-house', 29, null, '1845-11-29', null, 'TO TABLE A RESOLUTION', null, 'test-votes'),
    ('us-119-1-h-5', 'us-house', 119, 1, '2025-11-29', 5, 'On Passage', 'Passed', 'test-votes'),
    ('us-119-1-s-2', 'us-senate', 119, 1, '2025-03-01', 2, 'On the Motion', 'Agreed to', 'test-votes'),
    ('us-119-1-h-6', 'us-house', 119, 1, '2025-11-30', 6, 'On Motion to Adjourn', 'Failed', 'test-votes')`;
  await q`insert into editorial.wiki_entry (id, entity_type, entity_id, title, body_md, last_reviewed, reviewed_by, sources_json) values
    ('civil-rights-act-of-1964', 'bill', null, 'Civil Rights Act of 1964', 'First paragraph.\n\nSecond paragraph.', '2026-11-01', 'An Editor', null),
    ('draft-entry', 'bill', null, 'A draft', 'Not yet reviewed.', null, null, null)`;
}

describe("the archive", () => {
  test("is every Congress that has begun by the day, newest first, with the members, bills and roll calls the record holds", () => inRolledBackTransaction(async (tx) => {
    await seedWiki(tx);
    expect(await congresses("2026-11-29", tx)).toEqual([
      { number: 119, startDate: "2025-01-03", endDate: "2027-01-03", members: 4, bills: 2, rollCalls: 3 },
      { number: 29, startDate: "1845-03-04", endDate: "1847-03-03", members: 1, bills: 0, rollCalls: 1 },
    ]);
  }));
});

describe("a Congress", () => {
  test("is its dates with its members and roll calls counted by chamber", () => inRolledBackTransaction(async (tx) => {
    await seedWiki(tx);
    expect(await congressPage(119, tx)).toEqual({
      number: 119, startDate: "2025-01-03", endDate: "2027-01-03", house: 2, senate: 2, bills: 2, houseRollCalls: 2, senateRollCalls: 1,
    });
    expect(await congressPage(7, tx)).toBeNull();
  }));

  test("has its members by chamber then seat, each with the party and seat of their term in it", () => inRolledBackTransaction(async (tx) => {
    await seedWiki(tx);
    expect(await congressMembers(29, tx)).toEqual([
      { personId: "p-whig", name: "Wanda Whig", chamber: "U.S. House", party: "Whig", place: "IN-5" },
    ]);
  }));

  test("has its roll calls in the order they were taken, a page at a time", () => inRolledBackTransaction(async (tx) => {
    await seedWiki(tx);
    expect((await congressRollCalls(119, { page: 1, limit: 2 }, tx)).map((v) => v.id)).toEqual(["us-119-1-s-2", "us-119-1-h-5"]);
    expect((await congressRollCalls(119, { page: 2, limit: 2 }, tx)).map((v) => v.id)).toEqual(["us-119-1-h-6"]);
  }));
});

describe("on this day", () => {
  test("is the roll calls taken on that month and day in any year, the oldest first", () => inRolledBackTransaction(async (tx) => {
    await seedWiki(tx);
    expect(await onThisDay("11-29", { limit: 5 }, tx)).toEqual([
      { id: "us-29-h-v30", chamber: "U.S. House", congress: 29, date: "1845-11-29", question: "TO TABLE A RESOLUTION", result: null,
        yea: null, nay: null, bill: null, billTitle: null, sourceId: "test-votes" },
      { id: "us-119-1-h-5", chamber: "U.S. House", congress: 119, date: "2025-11-29", question: "On Passage", result: "Passed",
        yea: null, nay: null, bill: null, billTitle: null, sourceId: "test-votes" },
    ]);
  }));

  test("newest first and before a day, is the latest earlier roll call, with its count and its bill", () => inRolledBackTransaction(async (tx) => {
    await seedWiki(tx);
    expect((await tx`update public_record.vote_event set yea = 231, nay = 195, bill_id = 'us-119-hr-2' where id = 'us-119-1-h-5'`).count).toBe(1);
    await tx`insert into public_record.vote_event (id, body_id, congress, session, date, roll_number, question, result, source_id) values
      ('us-119-2-h-9', 'us-house', 119, 2, '2026-11-29', 9, 'On Passage', 'Failed', 'test-votes')`;
    expect(await onThisDay("11-29", { limit: 1, newest: true, before: "2026-01-01" }, tx)).toEqual([
      { id: "us-119-1-h-5", chamber: "U.S. House", congress: 119, date: "2025-11-29", question: "On Passage", result: "Passed",
        yea: 231, nay: 195, bill: "H.R. 2", billTitle: "Another", sourceId: "test-votes" },
    ]);
    expect((await onThisDay("11-29", { limit: 5, newest: true }, tx)).map((v) => v.id)).toEqual(["us-119-2-h-9", "us-119-1-h-5", "us-29-h-v30"]);
  }));
});

describe("a wiki entry", () => {
  test("is shown only once an editor has reviewed it", () => inRolledBackTransaction(async (tx) => {
    await seedWiki(tx);
    expect(await wikiEntry("civil-rights-act-of-1964", tx)).toEqual({
      id: "civil-rights-act-of-1964", title: "Civil Rights Act of 1964", bodyMd: "First paragraph.\n\nSecond paragraph.",
      lastReviewed: "2026-11-01", reviewedBy: "An Editor",
    });
    expect(await wikiEntry("draft-entry", tx)).toBeNull();
  }));
});
