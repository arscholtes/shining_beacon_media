// What a member's page reads: who they are, four key numbers, and their voting record.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { memberNumbers, memberProfile, votingRecord } from "../lib/db/member.ts";
import { IN, inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** The Indiana people, two more House Democrats, two committees, two bills and three roll calls, as the loaders store them. */
async function seedMember(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`update public_record.term set status = 'current' where person_id in ('p-rep', 'p-other', 'p-sen1', 'p-sen2')`;
  await q`update public_record.term set status = 'served' where person_id = 'p-gone'`;
  await q`insert into public_record.person (id, name) values ('p-dem2', 'Dana Demtwo'), ('p-dem3', 'Dale Demthree')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date, status) values
    ('p-dem2', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Democrat', '2025-01-03', '2027-01-03', 'current'),
    ('p-dem3', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Democrat', '2025-01-03', '2027-01-03', 'current')`;
  await q`insert into public_record.source (id, name, url) values ('test-votes', 'Test roll calls', 'https://example.org/votes')`;
  await q`insert into public_record.committee (id, body_id, name) values ('c-ways', 'us-house', 'Ways and Means'), ('c-ag', 'us-house', 'Agriculture')`;
  await q`insert into public_record.committee_membership (committee_id, person_id) values ('c-ways', 'p-rep'), ('c-ag', 'p-rep')`;
  await q`insert into public_record.bill (id, body_id, session, identifier, title, introduced, sponsor_id, law_number) values
    ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'First bill', '2025-02-01', 'p-rep', null),
    ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'Second bill', '2025-02-02', 'p-rep', '119-7')`;
  await q`insert into public_record.vote_event (id, body_id, congress, session, bill_id, date, roll_number, question, result,
                                                yea, nay, present, not_voting, source_id) values
    ('us-119-1-h-1', 'us-house', 119, 1, 'us-119-hr-1', '2025-03-01', 1, 'On Passage', 'Passed', 2, 1, 0, 0, 'test-votes'),
    ('us-119-1-h-2', 'us-house', 119, 1, null, '2025-03-02', 2, 'On Motion to Recommit', 'Failed', 3, 1, 0, 0, 'test-votes'),
    ('us-119-1-h-3', 'us-house', 119, 1, null, '2025-03-03', 3, 'On Agreeing to the Amendment', null, 1, 0, 0, 1, 'test-votes')`;
  // h-1: the Democrats said yea, as Rita did. h-2: two of three Democrats said yea; Rita said nay. h-3: Rita did not vote.
  await q`insert into public_record.vote_position (vote_event_id, person_id, option) values
    ('us-119-1-h-1', 'p-rep', 'Yea'), ('us-119-1-h-1', 'p-other', 'Nay'), ('us-119-1-h-1', 'p-dem2', 'Yea'),
    ('us-119-1-h-2', 'p-rep', 'Nay'), ('us-119-1-h-2', 'p-dem2', 'Yea'), ('us-119-1-h-2', 'p-dem3', 'Yea'), ('us-119-1-h-2', 'p-other', 'Yea'),
    ('us-119-1-h-3', 'p-rep', 'Not Voting'), ('us-119-1-h-3', 'p-dem2', 'Yea')`;
  await q`refresh materialized view public_record.party_side`; // as a load does after writing votes
}

describe("a member's profile", () => {
  test("names a sitting member's party, seat, service, next election and committees", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    expect(await memberProfile("p-rep", tx)).toEqual({
      id: "p-rep", name: "Rita Rep", party: "Democrat", chamber: "U.S. House", place: "IN-7", sitting: true,
      servingSince: "2025-01-03", nextElection: 2026, firstYear: 2025, lastYear: 2027,
      committees: [{ id: "c-ag", name: "Agriculture" }, { id: "c-ways", name: "Ways and Means" }], portrait: null,
    });
  }));

  test("gives a member who has left the years they served, and no next election", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    expect(await memberProfile("p-gone", tx)).toMatchObject({
      name: "Greg Gone", party: "Democrat", place: "IN-7", sitting: false, servingSince: null, nextElection: null,
      firstYear: 2023, lastYear: 2025, committees: [], portrait: null,
    });
  }));

  test("carries the portrait the store picks for them, with what its credit line needs", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    await tx`insert into public_record.source (id, name, url) values
      ('unitedstates-images', 'unitedstates/images', 'https://github.com/unitedstates/images'),
      ('wikimedia-commons', 'Wikimedia Commons', 'https://commons.wikimedia.org/')`;
    await tx`insert into public_record.portrait (person_id, source_id, file, url, page_url, license, license_url, author, attribution_required) values
      ('p-rep', 'wikimedia-commons', 'Rita Rep.jpg', 'https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/Rita%20Rep.jpg&width=450',
       'https://commons.wikimedia.org/wiki/File:Rita_Rep.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'A. Photographer', true),
      ('p-sen1', 'wikimedia-commons', 'Sam Senior.jpg', 'https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/Sam%20Senior.jpg&width=450',
       'https://commons.wikimedia.org/wiki/File:Sam_Senior.jpg', null, null, null, null)`;
    expect((await memberProfile("p-rep", tx))!.portrait).toEqual({
      sourceId: "wikimedia-commons", url: "https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/Rita%20Rep.jpg&width=450",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Rita_Rep.jpg", license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", author: "A. Photographer",
    });
    // An image whose source gives no licence is never shown.
    expect((await memberProfile("p-sen1", tx))!.portrait).toBeNull();
  }));

  test("is null for an id no one has", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    expect(await memberProfile("p-nobody", tx)).toBeNull();
  }));
});

describe("a member's key numbers", () => {
  test("are counted from the roll calls and bills, for the latest Congress they voted in", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    expect(await memberNumbers("p-rep", tx)).toEqual({
      congress: 119, rollCalls: 3, answered: 2, votedPercent: 66.7, withPartyPercent: 50, againstStated: 0,
      billsSponsored: 2, becameLaw: 1,
    });
  }));

  test("leave a share empty, not zero, when there is nothing to count", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    expect(await memberNumbers("p-gov", tx)).toEqual({
      congress: null, rollCalls: 0, answered: 0, votedPercent: null, withPartyPercent: null, againstStated: 0,
      billsSponsored: 0, becameLaw: 0,
    });
  }));
});

describe("a member's voting record", () => {
  test("is every roll call they appear on, newest first, with their vote, the source's result and the flags", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    expect(await votingRecord("p-rep", { filter: "all", page: 1, limit: 50 }, tx)).toEqual({
      hasMore: false,
      rows: [
        { voteId: "us-119-1-h-3", date: "2025-03-03", question: "On Agreeing to the Amendment", bill: null, option: "Not Voting",
          result: null, brokeWithParty: false, saidNotVoted: false, sourceId: "test-votes" },
        { voteId: "us-119-1-h-2", date: "2025-03-02", question: "On Motion to Recommit", bill: null, option: "Nay",
          result: "Failed", brokeWithParty: true, saidNotVoted: false, sourceId: "test-votes" },
        { voteId: "us-119-1-h-1", date: "2025-03-01", question: "On Passage", bill: { id: "us-119-hr-1", identifier: "H.R. 1" },
          option: "Yea", result: "Passed", brokeWithParty: false, saidNotVoted: false, sourceId: "test-votes" },
      ],
    });
  }));

  test("filtered to broke-with-party, is the votes where they took the other side from most of their party", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    const { rows } = await votingRecord("p-rep", { filter: "broke", page: 1, limit: 50 }, tx);
    expect(rows.map((r) => r.voteId)).toEqual(["us-119-1-h-2"]);
  }));

  test("filtered to said-not-voted, is empty while no stated position is on record", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    expect((await votingRecord("p-rep", { filter: "flip", page: 1, limit: 50 }, tx)).rows).toEqual([]);
  }));

  test("comes a page at a time, saying whether there are older votes", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    const first = await votingRecord("p-rep", { filter: "all", page: 1, limit: 2 }, tx);
    const second = await votingRecord("p-rep", { filter: "all", page: 2, limit: 2 }, tx);
    expect([first.hasMore, first.rows.map((r) => r.voteId)]).toEqual([true, ["us-119-1-h-3", "us-119-1-h-2"]]);
    expect([second.hasMore, second.rows.map((r) => r.voteId)]).toEqual([false, ["us-119-1-h-1"]]);
  }));

  test("filtered, answers within 2 s for a member with thousands of roll calls, on every page", () => inRolledBackTransaction(async (tx) => {
    await seedMember(tx);
    await seedLongRecord(tx);
    await tx`set local statement_timeout = '2s'`;
    for (const filter of ["broke", "flip"] as const) {
      for (const page of [1, 2, 60]) await votingRecord("p-rep", { filter, page, limit: 25 }, tx);
    }
    const first = await votingRecord("p-rep", { filter: "broke", page: 1, limit: 25 }, tx);
    expect([first.hasMore, first.rows[0]!.voteId, first.rows.every((r) => r.brokeWithParty)]).toEqual([true, "us-119-1-h-3100", true]);
  }), 30_000);
});

/**
 * Three thousand more House roll calls, each with sixty members voting their party's way and Rita voting against
 * the Democrats on every even-numbered one, among sixty thousand older Senate roll calls she had no part in,
 * with the statistics a load leaves behind.
 */
async function seedLongRecord(q: typeof sql): Promise<void> {
  await q`insert into public_record.person (id, name) select 'p-bulk-' || i, 'Bulk ' || i from generate_series(1, 60) i`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date, status)
          select 'p-bulk-' || i, 'us-house', 'Representative', ${IN + "/cd:5"}, '5',
                 case when i <= 30 then 'Democrat' else 'Republican' end, '2025-01-03', '2027-01-03', 'current'
          from generate_series(1, 60) i`;
  await q`insert into public_record.vote_event (id, body_id, congress, session, date, roll_number, question, source_id)
          select 'us-119-1-h-' || (100 + n), 'us-house', 119, 1, date '2025-04-01' + n / 10, 100 + n, 'On Passage', 'test-votes'
          from generate_series(1, 3000) n
          union all
          select 'us-100-1-s-' || n, 'us-senate', 100, 1, date '1987-01-06' + n / 20, n, 'On the Motion', 'test-votes'
          from generate_series(1, 60000) n`;
  await q`insert into public_record.vote_position (vote_event_id, person_id, option)
          select 'us-119-1-h-' || (100 + n), 'p-bulk-' || i, case when i <= 30 then 'Yea' else 'Nay' end
          from generate_series(1, 3000) n, generate_series(1, 60) i
          union all
          select 'us-119-1-h-' || (100 + n), 'p-rep', case when n % 2 = 0 then 'Nay' else 'Yea' end from generate_series(1, 3000) n`;
  await q`refresh materialized view public_record.party_side`;
  await q`analyze public_record.vote_position, public_record.vote_event, public_record.term, public_record.party_side`;
}
