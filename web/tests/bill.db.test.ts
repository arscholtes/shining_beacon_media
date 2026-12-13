// What a bill's page reads: the bill as its source gives it, how far it has got, every action, and the roll calls on it.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { billActions, billPage, billVotes } from "../lib/db/bill.ts";
import { IN, inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** The Indiana people, a House Democrat to cosponsor, one bill with its history, two cosponsors and the roll call on it. */
async function seedBill(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.person (id, name) values ('p-dem4', 'Dora Demfour')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date) values
    ('p-dem4', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Democrat', '2025-01-03', '2027-01-03')`;
  await q`insert into public_record.source (id, name, url) values
    ('test-bills', 'Test bills', 'https://example.org/bills'), ('test-votes', 'Test roll calls', 'https://example.org/votes')`;
  await q`insert into public_record.bill (id, body_id, session, identifier, title, short_title, summary, introduced, sponsor_id,
                                          status_text, law_number, url, source_id) values
    ('us-119-hr-5', 'us-house', '119', 'H.R. 5', 'Thing Appropriations Act, 2027', 'Thing Act',
     '<p>This bill does a thing.</p><p>It also &amp; does another.</p>', '2025-02-03', 'p-rep',
     'On passage Passed by recorded vote: 220 - 210 (Roll no. 10).', null, 'https://example.org/bills/hr5', 'test-bills')`;
  await q`insert into public_record.bill_action (bill_id, action_key, date, action_time, actor, source_system, description, action_code, roll_call_url) values
    ('us-119-hr-5', 'k1', '2025-02-03', null, 'Library of Congress', 'Library of Congress', 'Introduced in House', '1000', null),
    ('us-119-hr-5', 'k2', '2025-03-01', '14:05:00', 'House floor actions', 'House floor actions',
     'On passage Passed by recorded vote: 220 - 210 (Roll no. 10).', 'H37100', 'https://example.org/votes/10'),
    ('us-119-hr-5', 'k3', '2025-03-01', '14:05:00', 'Library of Congress', 'Library of Congress', 'Passed/agreed to in House', '8000', null)`;
  await q`insert into public_record.bill_cosponsor (bill_id, person_id, date, withdrawn, original) values
    ('us-119-hr-5', 'p-other', '2025-02-03', null, true), ('us-119-hr-5', 'p-dem4', '2025-02-10', null, false),
    ('us-119-hr-5', 'p-gone', '2025-02-11', '2025-02-20', false)`;
  await q`insert into public_record.vote_event (id, body_id, congress, session, bill_id, date, time, roll_number, question, result,
                                                yea, nay, not_voting, url, source_id) values
    ('us-119-1-h-10', 'us-house', 119, 1, 'us-119-hr-5', '2025-03-01', '14:05', 10, 'On Passage', 'Passed', 220, 210, 5,
     'https://example.org/votes/10', 'test-votes')`;
}

describe("a bill", () => {
  test("is given as its source gives it, with its sponsor, its cosponsors by party, and the step the view decides", () => inRolledBackTransaction(async (tx) => {
    await seedBill(tx);
    expect(await billPage("us-119-hr-5", tx)).toEqual({
      id: "us-119-hr-5", identifier: "H.R. 5", congress: 119, chamber: "U.S. House",
      title: "Thing Appropriations Act, 2027", introducedAs: "Thing Act", introduced: "2025-02-03",
      sponsor: { id: "p-rep", name: "Rita Rep", party: "Democrat", place: "IN-7" },
      cosponsors: 2, withdrawn: 1, cosponsorParties: { Democrat: 1, Republican: 1 },
      step: 2, stepName: "Passed one chamber", statusText: "On passage Passed by recorded vote: 220 - 210 (Roll no. 10).",
      lawNumber: null, url: "https://example.org/bills/hr5", summary: "<p>This bill does a thing.</p><p>It also &amp; does another.</p>",
      plainSummary: null, sourceId: "test-bills",
    });
  }));

  test("is named by its current title, with the name it was introduced under only when that name has changed", () => inRolledBackTransaction(async (tx) => {
    await seedBill(tx);
    expect(await billPage("us-119-hr-5", tx)).toMatchObject({ title: "Thing Appropriations Act, 2027", introducedAs: "Thing Act" });
    await tx`update public_record.bill set title = 'Thing Act' where id = 'us-119-hr-5'`;
    expect(await billPage("us-119-hr-5", tx)).toMatchObject({ title: "Thing Act", introducedAs: null });
  }));

  test("has no second name when its two titles differ only in punctuation or capitals", () => inRolledBackTransaction(async (tx) => {
    await seedBill(tx);
    await tx`update public_record.bill set title = ${"Thing Veterans' Roads-Rail Act"}, short_title = ${"Thing veterans’ Roads–Rail Act."}
             where id = 'us-119-hr-5'`;
    expect(await billPage("us-119-hr-5", tx)).toMatchObject({ title: "Thing Veterans' Roads-Rail Act", introducedAs: null });
  }));

  test("counts a cosponsor by the party of the term that covered the day they signed on, when their party changed between terms", () => inRolledBackTransaction(async (tx) => {
    await seedBill(tx);
    await tx`insert into public_record.person (id, name) values ('p-switch', 'Sam Switch')`;
    await tx`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date) values
      ('p-switch', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Republican', '2023-01-03', '2025-01-03'),
      ('p-switch', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Independent', '2025-01-03', '2027-01-03')`;
    await tx`insert into public_record.bill_cosponsor (bill_id, person_id, date, withdrawn, original) values ('us-119-hr-5', 'p-switch', '2025-02-12', null, false)`;
    expect(await billPage("us-119-hr-5", tx)).toMatchObject({ cosponsors: 3, cosponsorParties: { Democrat: 1, Republican: 1, Independent: 1 } });
  }));

  test("is null for an id no bill has", () => inRolledBackTransaction(async (tx) => {
    await seedBill(tx);
    expect(await billPage("us-119-hr-999", tx)).toBeNull();
  }));
});

describe("a bill's actions", () => {
  test("are every action the source lists, newest first, each with the system that recorded it", () => inRolledBackTransaction(async (tx) => {
    await seedBill(tx);
    expect(await billActions("us-119-hr-5", tx)).toEqual([
      { date: "2025-03-01", time: "14:05:00", recordedBy: "House floor actions",
        description: "On passage Passed by recorded vote: 220 - 210 (Roll no. 10).", rollCallUrl: "https://example.org/votes/10" },
      { date: "2025-03-01", time: "14:05:00", recordedBy: "Library of Congress", description: "Passed/agreed to in House", rollCallUrl: null },
      { date: "2025-02-03", time: null, recordedBy: "Library of Congress", description: "Introduced in House", rollCallUrl: null },
    ]);
  }));
});

describe("the roll calls on a bill", () => {
  test("are the votes linked to it, newest first, with the source's own result and count", () => inRolledBackTransaction(async (tx) => {
    await seedBill(tx);
    expect(await billVotes("us-119-hr-5", tx)).toEqual([{
      id: "us-119-1-h-10", chamber: "U.S. House", date: "2025-03-01", question: "On Passage", result: "Passed",
      yea: 220, nay: 210, notVoting: 5, bill: null, url: "https://example.org/votes/10", sourceId: "test-votes",
    }]);
  }));
});
