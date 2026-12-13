// What a roll call's page reads: the vote as its source gives it, every member's answer, and any name the source lists
// that matches no person we hold.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { listedVoters, voteMembers, votePage } from "../lib/db/vote.ts";
import { IN, inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** The Indiana people, a bill, and three roll calls: an ordinary one, one whose file's totals differ from its rows, and a
 * secret-session vote kept with the Senate's note. */
async function seedVotes(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.person (id, name) values ('p-dem2', 'Dana Demtwo')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date) values
    ('p-dem2', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Democrat', '2025-01-03', '2027-01-03')`;
  await q`insert into public_record.source (id, name, url) values ('test-votes', 'Test roll calls', 'https://example.org/votes')`;
  await q`insert into public_record.bill (id, body_id, session, identifier, title, short_title) values
    ('us-119-hr-5', 'us-house', '119', 'H.R. 5', 'Thing Appropriations Act, 2027', 'Thing Act')`;
  await q`insert into public_record.vote_event (id, body_id, congress, session, bill_id, date, time, roll_number, question, motion, vote_type,
                                                result, yea, nay, present, not_voting, stated_totals, source_note, url, source_id) values
    ('us-119-1-h-10', 'us-house', 119, 1, 'us-119-hr-5', '2025-03-01', '14:05', 10, 'On Passage', 'Thing Act', 'RECORDED VOTE',
     'Passed', 2, 1, 0, 1, null, null, 'https://example.org/votes/10', 'test-votes'),
    ('us-119-1-h-11', 'us-house', 119, 1, null, '2025-03-02', '10:00', 11, 'Election of the Speaker', null, null,
     'Rep', null, null, null, null, '{"Rita Rep": 2, "Olive Otherdistrict": 1}', null, 'https://example.org/votes/11', 'test-votes'),
    ('us-119-1-s-9', 'us-senate', 119, 1, null, '2025-03-03', '13:03', 9, 'On the Motion', 'Motion to Open the Doors', null,
     'Motion Agreed to', null, null, null, null, null, 'Vote data is unavailable due to secret session.', 'https://example.org/votes/s9', 'test-votes')`;
  await q`insert into public_record.vote_position (vote_event_id, person_id, option) values
    ('us-119-1-h-10', 'p-rep', 'Yea'), ('us-119-1-h-10', 'p-dem2', 'Yea'), ('us-119-1-h-10', 'p-other', 'Nay'),
    ('us-119-1-h-11', 'p-rep', 'Rita Rep'), ('us-119-1-h-11', 'p-other', 'Olive Otherdistrict')`;
  await q`insert into public_record.vote_listed_voter (vote_event_id, scheme, value, name, party, state, option) values
    ('us-119-1-h-10', 'bioguide', 'Z999999', 'Memberelect', 'R', 'IN', 'Not Voting')`;
  await q`refresh materialized view public_record.party_side`;
}

describe("a roll call", () => {
  test("is given as its source gives it, with the bill it was on", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await votePage("us-119-1-h-10", tx)).toEqual({
      id: "us-119-1-h-10", chamber: "U.S. House", congress: 119, session: 1, rollNumber: 10, date: "2025-03-01", time: "14:05",
      question: "On Passage", motion: "Thing Act", voteType: "RECORDED VOTE", threshold: null, result: "Passed",
      yea: 2, nay: 1, present: 0, notVoting: 1, statedTotals: null, sourceNote: null,
      bill: { id: "us-119-hr-5", identifier: "H.R. 5", title: "Thing Appropriations Act, 2027" }, url: "https://example.org/votes/10", sourceId: "test-votes",
    });
  }));

  test("keeps the source's own totals beside the rows when they differ", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect((await votePage("us-119-1-h-11", tx))?.statedTotals).toEqual({ "Rita Rep": 2, "Olive Otherdistrict": 1 });
  }));

  test("keeps the source's own note, and no totals, when the source says its data is unavailable", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await votePage("us-119-1-s-9", tx)).toMatchObject({
      result: "Motion Agreed to", yea: null, nay: null, sourceNote: "Vote data is unavailable due to secret session.",
    });
  }));

  test("is null for an id no roll call has", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await votePage("us-119-1-h-999", tx)).toBeNull();
  }));
});

describe("a roll call's members", () => {
  test("are every member's answer, with their party and seat on the day and whether they voted with their party", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await voteMembers("us-119-1-h-10", tx)).toEqual([
      { personId: "p-dem2", name: "Dana Demtwo", party: "Democrat", place: "IN-5", option: "Yea", withParty: true },
      { personId: "p-other", name: "Olive Otherdistrict", party: "Republican", place: "IN-5", option: "Nay", withParty: true },
      { personId: "p-rep", name: "Rita Rep", party: "Democrat", place: "IN-7", option: "Yea", withParty: true },
    ]);
  }));

  test("are none for a vote kept without its member rows", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await voteMembers("us-119-1-s-9", tx)).toEqual([]);
  }));
});

describe("names a roll call lists that match no person we hold", () => {
  test("are given as the source prints them", () => inRolledBackTransaction(async (tx) => {
    await seedVotes(tx);
    expect(await listedVoters("us-119-1-h-10", tx)).toEqual([
      { scheme: "bioguide", value: "Z999999", name: "Memberelect", party: "R", state: "IN", option: "Not Voting" },
    ]);
  }));
});
