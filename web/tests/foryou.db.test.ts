// What a signed-in reader's page reads: the names of their districts, how their own members voted, and bills by people they follow.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { billsBy, memberVotes, placesOf } from "../lib/db/foryou.ts";
import { IN, inRolledBackTransaction, seedIndiana, STATEHOUSE } from "./helpers/db.ts";

afterAll(() => sql.end());

const MINE = ["p-rep", "p-sen1", "p-sen2", "p-elect"];

/** Three roll calls and three bills on top of the Indiana people. Only the House member for IN-5 votes on roll call 2. */
async function seedVotes(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.bill (id, body_id, identifier, title, short_title, introduced, sponsor_id) values
    ('us-119-hr-1', 'us-house', 'H.R. 1', 'A bill by my member', 'My Member Act', '2026-03-01', 'p-rep'),
    ('us-119-hr-2', 'us-house', 'H.R. 2', 'A bill by another district', 'Another District Act', '2026-06-01', 'p-other'),
    ('us-119-s-3', 'us-senate', 'S. 3', 'A newer bill by my senator', null, '2026-11-18', 'p-sen1')`;
  await q`insert into public_record.vote_event (id, body_id, bill_id, date, time, roll_number, question, result, yea, nay, not_voting, url) values
    ('us-119-2-h-1', 'us-house', 'us-119-hr-1', '2026-04-01', '14:05', 1, 'On Passage', 'Passed', 220, 210, 5, 'https://example.org/1'),
    ('us-119-2-h-2', 'us-house', null, '2026-11-20', '10:00', 2, 'On the Motion', 'Agreed to', 1, 0, 0, 'https://example.org/2'),
    ('us-119-2-s-3', 'us-senate', null, '2026-11-19', '11:13', 3, 'On the Nomination', 'Nomination Confirmed', 49, 43, 8, 'https://example.org/3')`;
  await q`insert into public_record.vote_position (vote_event_id, person_id, option) values
    ('us-119-2-h-1', 'p-rep', 'Aye'), ('us-119-2-h-1', 'p-other', 'No'),
    ('us-119-2-h-2', 'p-other', 'Yea'),
    ('us-119-2-s-3', 'p-sen1', 'Nay'), ('us-119-2-s-3', 'p-sen2', 'Not Voting')`;
}

describe("the names of a reader's districts", () => {
  test("run from the state down to the statehouse district", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    expect(await placesOf([...STATEHOUSE].reverse(), tx)).toEqual([
      { id: IN, name: "Indiana", type: "state" },
      { id: `${IN}/cd:7`, name: "IN-7", type: "congressional_district" },
      { id: `${IN}/sldu:46`, name: "Senate 46", type: "state_upper_district" },
      { id: `${IN}/sldl:97`, name: "House 97", type: "state_lower_district" },
    ]);
  }));
});

describe("how a reader's members voted", () => {
  test("lists the roll calls they voted on, newest first, and no roll call only another district voted on", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect((await memberVotes(MINE, 10, tx)).map((v) => v.id)).toEqual(["us-119-2-s-3", "us-119-2-h-1"]);
  }));

  test("gives each of their members' positions in the source's own word, and nobody else's", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    const [senate, house] = await memberVotes(MINE, 10, tx);
    expect(senate!.positions).toEqual([
      { personId: "p-sen2", name: "Jo Junior", option: "Not Voting" }, { personId: "p-sen1", name: "Sam Senior", option: "Nay" },
    ]);
    expect(house!.positions).toEqual([{ personId: "p-rep", name: "Rita Rep", option: "Aye" }]);
    expect(house).toMatchObject({ result: "Passed", yea: 220, nay: 210, bill: { id: "us-119-hr-1", identifier: "H.R. 1", title: "A bill by my member" } });
  }));

  test("never shows a vote for a member-elect, who has cast none", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    const names = (await memberVotes(MINE, 10, tx)).flatMap((v) => v.positions.map((p) => p.personId));
    expect(names).not.toContain("p-elect");
    expect(await memberVotes(["p-elect"], 10, tx)).toEqual([]);
  }));

  test("stops at the number asked for", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect((await memberVotes(MINE, 1, tx)).map((v) => v.id)).toEqual(["us-119-2-s-3"]);
  }));
});

describe("bills by people a reader has", () => {
  test("are the ones those people introduced, newest first", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect((await billsBy(MINE, 10, tx)).map((b) => [b.id, b.sponsor])).toEqual([
      ["us-119-s-3", "Sam Senior"], ["us-119-hr-1", "Rita Rep"],
    ]);
  }));

  test("include a followed person's bill and carry its step from bill_status", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await billsBy(["p-other"], 10, tx)).toEqual([{
      id: "us-119-hr-2", event: "bill_introduced", date: "2026-06-01", identifier: "H.R. 2", title: "A bill by another district",
      sponsor: "Olive Otherdistrict", step: 1, stepName: "Introduced", sourceId: null,
    }]);
  }));

  test("are empty for a reader with nobody", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await billsBy([], 10, tx)).toEqual([]);
    expect(await memberVotes([], 10, tx)).toEqual([]);
  }));
});
