// What the floor reads: who holds each seat today, the chamber's latest roll call, this week's House list, and the bills
// moving in the current Congress.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { latestVote, seatedMembers, trackedBills, weekOnTheFloor } from "../lib/db/floor.ts";
import { IN, inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

async function seedFloor(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.source (id, name, url) values ('test-votes', 'Test roll calls', null), ('test-floor', 'Test floor', null)`;
  await q`insert into public_record.bill (id, body_id, session, identifier, title, short_title, introduced, status_text) values
    ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'First bill', 'First Act', '2025-01-10', 'Passed House'),
    ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'Second bill', null, '2025-01-11', 'Referred to committee'),
    ('us-118-hr-9', 'us-house', '118', 'H.R. 9', 'Old bill', null, '2023-01-11', 'Became law')`;
  await q`insert into public_record.bill_action (bill_id, action_key, date, source_system, description, action_code) values
    ('us-119-hr-1', 'a1', '2026-11-18', 'Library of Congress', 'Passed/agreed to in House', '8000'),
    ('us-119-hr-2', 'a2', '2026-11-10', 'Library of Congress', 'Referred to committee', 'H11100')`;
  await q`insert into public_record.vote_event (id, body_id, congress, session, bill_id, date, time, roll_number, question, result, yea, nay, not_voting, source_id) values
    ('us-119-2-h-40', 'us-house', 119, 2, 'us-119-hr-1', '2026-11-18', '15:00', 40, 'On Passage', 'Passed', 1, 0, 1, 'test-votes'),
    ('us-119-2-h-39', 'us-house', 119, 2, null, '2026-11-17', '12:00', 39, 'On Motion to Adjourn', 'Failed', 0, 1, 1, 'test-votes')`;
  await q`insert into public_record.vote_position (vote_event_id, person_id, option) values
    ('us-119-2-h-40', 'p-rep', 'Yea'), ('us-119-2-h-40', 'p-other', 'Not Voting'), ('us-119-2-h-39', 'p-rep', 'Nay')`;
  await q`insert into public_record.schedule_item (body_id, source_item_id, week, category, legis_num, bill_id, title, added_at, removed_at, source_id) values
    ('us-house', 'i1', '2026-11-16', 'Items that may be considered pursuant to a rule', 'H.R. 1', 'us-119-hr-1', 'First Act', '2026-11-13', null, 'test-floor'),
    ('us-house', 'i2', '2026-11-16', 'Items that may be considered under suspension of the rules', 'H.R. 77', null, 'A bill we do not hold', '2026-11-13', null, 'test-floor'),
    ('us-house', 'i3', '2026-11-16', 'Items that may be considered under suspension of the rules', 'H.R. 78', null, 'Pulled', '2026-11-13', '2026-11-14', 'test-floor'),
    ('us-house', 'i0', '2026-11-09', 'Items that may be considered under suspension of the rules', 'H.R. 70', null, 'Last week', '2026-11-06', null, 'test-floor')`;
  await q`insert into public_record.schedule_item (body_id, source_item_id, week, category, legis_num, title, added_at, gone_from_file, source_id) values
    ('us-house', 'i4', '2026-11-16', 'Items that may be considered under suspension of the rules', 'H.R. 79', 'Gone without a date', '2026-11-13', true, 'test-floor')`;
}

describe("the seats of a chamber", () => {
  test("are the members whose term in it covers the day, with their party, seat, state and the day it joined the Union, by seat", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    await tx`update public_record.jurisdiction set admitted = '1816-12-11' where id = ${IN}`;
    expect(await seatedMembers("us-house", "2026-11-29", tx)).toEqual([
      { personId: "p-other", name: "Olive Otherdistrict", party: "Republican", place: "IN-5", state: "IN", stateName: "Indiana", admitted: "1816-12-11" },
      { personId: "p-rep", name: "Rita Rep", party: "Democrat", place: "IN-7", state: "IN", stateName: "Indiana", admitted: "1816-12-11" },
    ]);
  }));

  test("in the Senate sit for the state itself, with its initials and the day it joined", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    await tx`update public_record.jurisdiction set admitted = '1816-12-11' where id = ${IN}`;
    expect((await seatedMembers("us-senate", "2026-11-29", tx)).map(({ name, place, state, admitted }) => ({ name, place, state, admitted }))).toEqual([
      { name: "Jo Junior", place: "Indiana", state: "IN", admitted: "1816-12-11" },
      { name: "Sam Senior", place: "Indiana", state: "IN", admitted: "1816-12-11" },
    ]);
  }));

  test("carry their state's name, in the House, the Senate and a statehouse alike", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    const names = async (body: string) => (await seatedMembers(body, "2026-11-29", tx)).map((m) => m.stateName);
    expect([...await names("us-house"), ...await names("us-senate"), ...await names("in-lower")]).toEqual(Array(5).fill("Indiana"));
  }));

  test("are the members-elect on the day their term starts, and no longer the members whose term ended that day", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    expect((await seatedMembers("us-house", "2027-01-03", tx)).map((m) => m.personId)).toEqual(["p-elect"]);
  }));
});

describe("a chamber's latest roll call", () => {
  test("is its newest, with each member's answer", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    expect(await latestVote("us-house", tx)).toEqual({
      id: "us-119-2-h-40", date: "2026-11-18", question: "On Passage", result: "Passed", bill: { id: "us-119-hr-1", identifier: "H.R. 1" },
      answers: { "p-rep": "Yea", "p-other": "Not Voting" },
    });
  }));

  test("is null for a chamber with no roll call in the record", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    expect(await latestVote("in-lower", tx)).toBeNull();
  }));
});

describe("this week on the floor", () => {
  test("is the House's list for the latest week begun by the day, without items it has taken off", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    expect(await weekOnTheFloor("2026-11-20", tx)).toEqual({
      week: "2026-11-16",
      items: [
        { category: "Items that may be considered pursuant to a rule", legisNum: "H.R. 1", billId: "us-119-hr-1", title: "First Act" },
        { category: "Items that may be considered under suspension of the rules", legisNum: "H.R. 77", billId: null, title: "A bill we do not hold" },
      ],
    });
  }));
});

describe("the bill tracker", () => {
  test("is the current Congress's bills, most recently acted on first, with the step the view decides", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    expect(await trackedBills({ congress: 119, search: null, limit: 20 }, tx)).toEqual([
      { id: "us-119-hr-1", identifier: "H.R. 1", title: "First bill", step: 2, stepName: "Passed one chamber", statusText: "Passed House", lastAction: "2026-11-18" },
      { id: "us-119-hr-2", identifier: "H.R. 2", title: "Second bill", step: 1, stepName: "Introduced", statusText: "Referred to committee", lastAction: "2026-11-10" },
    ]);
  }));

  test("finds a bill by its number or its title", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    expect((await trackedBills({ congress: 119, search: "hr 2", limit: 20 }, tx)).map((b) => b.id)).toEqual(["us-119-hr-2"]);
    expect((await trackedBills({ congress: 119, search: "first", limit: 20 }, tx)).map((b) => b.id)).toEqual(["us-119-hr-1"]);
  }));

  test("finds a bill by its current title and by the name it was introduced under", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    expect((await trackedBills({ congress: 119, search: "first bill", limit: 20 }, tx)).map((b) => b.id)).toEqual(["us-119-hr-1"]);
    expect((await trackedBills({ congress: 119, search: "first act", limit: 20 }, tx)).map((b) => b.id)).toEqual(["us-119-hr-1"]);
  }));

  test("reads only the first 100 characters of what was typed", () => inRolledBackTransaction(async (tx) => {
    await seedFloor(tx);
    const typed = "First Act".padEnd(100, " ") + "and then a great deal more";
    expect((await trackedBills({ congress: 119, search: typed, limit: 20 }, tx)).map((b) => b.id)).toEqual(["us-119-hr-1"]);
  }));
});
