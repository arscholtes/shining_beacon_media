// What the front page reads: floor status, the latest roll calls and bills, counts, and the sources behind them.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { chamberStatuses, counts, latestBills, latestVotes, nextCongress, sittingCongress, sourcesOf } from "../lib/db/home.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** Three roll calls and four bills on top of the Indiana people, with the feed events the collectors would record. */
async function seedRecord(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.source (id, name, url) values
    ('test-votes', 'Test roll calls', 'https://example.org/votes'), ('test-bills', 'Test bills', 'https://example.org/bills'),
    ('test-floor', 'Test floor', 'https://example.org/floor'), ('test-unused', 'Never read', null)`;
  await q`insert into public_record.bill (id, body_id, identifier, title, short_title, introduced, sponsor_id, law_number, source_id) values
    ('us-119-hr-1', 'us-house', 'H.R. 1', 'First bill', null, '2026-01-05', 'p-rep', null, 'test-bills'),
    ('us-119-hr-2', 'us-house', 'H.R. 2', 'Second bill', null, '2026-03-01', 'p-other', null, 'test-bills'),
    ('us-119-s-3', 'us-senate', 'S. 3', 'Third bill', null, '2026-11-18', 'p-sen1', null, 'test-bills'),
    ('us-119-s-4', 'us-senate', 'S. 4', 'A law', 'Law as Introduced Act', '2025-02-02', 'p-sen2', '119-40', 'test-bills')`;
  await q`insert into public_record.bill_action (bill_id, date, description, action_code, source_system) values
    ('us-119-s-4', '2026-11-19', 'Became Public Law No: 119-40.', '36000', 'Library of Congress'),
    ('us-119-hr-2', '2026-04-01', 'Passed House', '8000', 'Library of Congress')`;
  await q`insert into public_record.vote_event (id, body_id, bill_id, date, time, roll_number, question, result, yea, nay, not_voting, url, source_id) values
    ('us-119-2-h-10', 'us-house', 'us-119-hr-2', '2026-04-01', '14:05', 10, 'On Passage', 'Passed', 220, 210, 5, 'https://example.org/votes/10', 'test-votes'),
    ('us-119-2-s-11', 'us-senate', null, '2026-11-19', '11:13', 11, 'On the Nomination', 'Nomination Confirmed', 49, 43, 8, 'https://example.org/votes/11', 'test-votes'),
    ('us-119-2-s-12', 'us-senate', 'us-119-s-4', '2026-11-19', '16:40', 12, 'On Passage of the Bill', 'Bill Passed', 60, 38, 2, 'https://example.org/votes/12', 'test-votes'),
    ('us-119-2-h-9', 'us-house', null, '2026-01-03', '13:00', 9, 'Election of the Speaker', 'Johnson', null, null, null, 'https://example.org/votes/9', 'test-votes')`;
  await q`insert into editorial.event (key, event_type, entity_type, entity_id, occurred_at) values
    ('vote_result:us-119-2-h-10', 'vote_result', 'vote_event', 'us-119-2-h-10', '2026-04-01'),
    ('vote_result:us-119-2-s-11', 'vote_result', 'vote_event', 'us-119-2-s-11', '2026-11-19'),
    ('vote_result:us-119-2-s-12', 'vote_result', 'vote_event', 'us-119-2-s-12', '2026-11-19'),
    ('vote_result:us-119-2-h-9', 'vote_result', 'vote_event', 'us-119-2-h-9', '2026-01-03'),
    ('bill_introduced:us-119-hr-1', 'bill_introduced', 'bill', 'us-119-hr-1', '2026-01-05'),
    ('bill_introduced:us-119-hr-2', 'bill_introduced', 'bill', 'us-119-hr-2', '2026-03-01'),
    ('bill_introduced:us-119-s-3', 'bill_introduced', 'bill', 'us-119-s-3', '2026-11-18'),
    ('became_law:us-119-s-4', 'became_law', 'bill', 'us-119-s-4', '2026-11-19')`;
}

describe("floor status", () => {
  test("is the newest sitting of each chamber, as the view decides it", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    await tx`insert into public_record.floor_day (body_id, convened_at, adjourned_at, next_convene_at, next_is_pro_forma, source_id) values
      ('us-house', '2026-11-20T09:00:00', '2026-11-20T15:00:00', '2026-11-24T12:00:00', null, 'test-floor'),
      ('us-house', '2026-11-24T12:00:00', '2026-11-24T12:03:26', '2026-11-27T12:00:00', null, 'test-floor'),
      ('us-senate', '2026-11-24T15:00:01', null, null, null, 'test-floor')`;
    expect(await chamberStatuses(tx)).toEqual([
      { body: "us-house", name: "U.S. House", inSession: false, convenedAt: "2026-11-24T12:00:00", adjournedAt: "2026-11-24T12:03:26",
        nextConveneAt: "2026-11-27T12:00:00", nextIsProForma: null, sourceId: "test-floor", logAt: null, logSaid: null },
      { body: "us-senate", name: "U.S. Senate", inSession: true, convenedAt: "2026-11-24T15:00:01", adjournedAt: null,
        nextConveneAt: null, nextIsProForma: null, sourceId: "test-floor", logAt: null, logSaid: null },
    ]);
  }));

  test("lists a Senate sitting known only from the Press Gallery's floor log, with the log as its source", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    await tx`insert into public_record.source (id, name, url) values ('senate-floor-log', 'Senate floor log', 'https://www.dailypress.senate.gov/')`;
    await tx`insert into public_record.floor_day (body_id, convened_at, adjourned_at, next_convene_at, next_is_pro_forma, source_id) values
      ('us-senate', '2026-12-03T10:00:00', '2026-12-03T19:49:00', '2026-12-07T15:00:00', null, 'test-floor')`;
    await tx`insert into public_record.floor_action (body_id, source_action_id, acted_at, description, source_id) values
      ('us-senate', '168598-000', '2026-12-07T15:00:00', 'The Senate is in session and are now in a period of morning business.', 'senate-floor-log'),
      ('us-senate', '168598-001', '2026-12-07T15:08:00', 'Majority Leader Thune spoke on the NDAA.', 'senate-floor-log')`;
    expect(await chamberStatuses(tx)).toEqual([
      { body: "us-senate", name: "U.S. Senate", inSession: true, convenedAt: "2026-12-07T15:00:00", adjournedAt: null,
        nextConveneAt: null, nextIsProForma: null, sourceId: "senate-floor-log",
        logAt: "2026-12-07T15:08:00", logSaid: "Majority Leader Thune spoke on the NDAA." },
    ]);
  }));

  test("is empty, not an error, before any sitting is loaded", () => inRolledBackTransaction(async (tx) => {
    expect(await chamberStatuses(tx)).toEqual([]);
  }));
});

describe("the next Congress", () => {
  test("is the first one that has not begun", () => inRolledBackTransaction(async (tx) => {
    await tx`insert into public_record.congress (number, start_date, end_date) values
      (119, '2025-01-03', '2027-01-03'), (120, '2027-01-03', '2029-01-03'), (121, '2029-01-03', '2031-01-03')`;
    expect(await nextCongress("2026-11-25", tx)).toEqual({ number: 120, startDate: "2027-01-03" });
    expect(await nextCongress("2031-06-01", tx)).toBeNull();
  }));
});

describe("the sitting Congress", () => {
  test("is the one that began last, from the day it begins, and needs no later one on record", () => inRolledBackTransaction(async (tx) => {
    await tx`insert into public_record.congress (number, start_date, end_date) values
      (119, '2025-01-03', '2027-01-03'), (120, '2027-01-03', '2029-01-03')`;
    expect(await sittingCongress("2027-01-02", tx)).toEqual({ number: 119, startDate: "2025-01-03" });
    expect(await sittingCongress("2027-01-03", tx)).toEqual({ number: 120, startDate: "2027-01-03" });
    expect(await sittingCongress("2028-07-04", tx)).toEqual({ number: 120, startDate: "2027-01-03" });
  }));

  test("stops, naming the table, when the record holds none that has begun", () => inRolledBackTransaction(async (tx) => {
    await expect(sittingCongress("2027-01-03", tx)).rejects.toThrow("public_record.congress");
  }));
});

describe("the latest roll calls", () => {
  test("are the newest first, later in the day before earlier", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    expect((await latestVotes(3, tx)).map((v) => v.id)).toEqual(["us-119-2-s-12", "us-119-2-s-11", "us-119-2-h-10"]);
  }));

  test("carry the source's own result and totals, and the bill when there is one", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    const [passage, nomination] = await latestVotes(2, tx);
    expect(passage).toEqual({
      id: "us-119-2-s-12", chamber: "U.S. Senate", date: "2026-11-19", question: "On Passage of the Bill", result: "Bill Passed",
      yea: 60, nay: 38, notVoting: 2, bill: { id: "us-119-s-4", identifier: "S. 4", title: "A law" },
      url: "https://example.org/votes/12", sourceId: "test-votes",
    });
    expect(nomination!.result).toBe("Nomination Confirmed");
    expect(nomination!.bill).toBeNull();
  }));

  test("keep a vote with no yea or nay totals as the source gave it", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    const speaker = (await latestVotes(10, tx)).find((v) => v.id === "us-119-2-h-9")!;
    expect(speaker).toMatchObject({ result: "Johnson", yea: null, nay: null, notVoting: null });
  }));
});

describe("the latest bills", () => {
  test("are the newest first, a law ahead of a bill introduced the same day or earlier", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    expect((await latestBills(3, tx)).map((b) => [b.id, b.event])).toEqual([
      ["us-119-s-4", "became_law"], ["us-119-s-3", "bill_introduced"], ["us-119-hr-2", "bill_introduced"],
    ]);
  }));

  test("carry the step the bill_status view gives and the sponsor's name", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    const bills = await latestBills(4, tx);
    expect(bills[0]).toEqual({
      id: "us-119-s-4", event: "became_law", date: "2026-11-19", identifier: "S. 4", title: "A law", sponsor: "Jo Junior",
      step: 5, stepName: "Became law", sourceId: "test-bills",
    });
    expect(bills.find((b) => b.id === "us-119-hr-2")).toMatchObject({ step: 2, stepName: "Passed one chamber" });
    expect(bills.find((b) => b.id === "us-119-hr-1")).toMatchObject({ step: 1, stepName: "Introduced" });
  }));

  test("are empty, not an error, before any are loaded", () => inRolledBackTransaction(async (tx) => {
    expect(await latestBills(3, tx)).toEqual([]);
    expect(await latestVotes(3, tx)).toEqual([]);
  }));
});

describe("the counts beside each branch", () => {
  test("match the tables", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    await tx`insert into public_record.committee (id, body_id, name) values ('c-1', 'us-house', 'Ways and Means')`;
    // Six sitting legislators in the fixture hold a seat on 2026-11-25; the member-elect, the former member and the governor do not count.
    expect(await counts("2026-11-25", tx)).toEqual({ bills: 4, votes: 4, committees: 1, legislators: 6 });
  }));
});

describe("the sources a page names", () => {
  test("are the ones it read, in name order, and no others", () => inRolledBackTransaction(async (tx) => {
    await seedRecord(tx);
    expect(await sourcesOf(["test-votes", "test-bills", "test-votes"], tx)).toEqual([
      { id: "test-bills", name: "Test bills", url: "https://example.org/bills" },
      { id: "test-votes", name: "Test roll calls", url: "https://example.org/votes" },
    ]);
    expect(await sourcesOf([], tx)).toEqual([]);
  }));
});
