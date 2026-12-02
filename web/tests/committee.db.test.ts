// What a committee's page and the Floor's committee list read: the committee as its source gives it, its subcommittees,
// and who sits on it.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { chamberCommittees, committeeMembers, committeePage } from "../lib/db/committee.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** The Indiana people, a House committee with two subcommittees, another with no one on it, and an Open States committee
 * whose id holds a slash, as the loaders store them. */
async function seedCommittees(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.source (id, name, url) values ('test-committees', 'Test committees', null)`;
  await q`insert into public_record.committee (id, body_id, parent_id, name, classification, url, jurisdiction_text, source_id) values
    ('HSAP', 'us-house', null, 'House Committee on Appropriations', 'house', 'https://example.org/approps', 'Writes the funding bills.', 'test-committees'),
    ('HSAP02', 'us-house', 'HSAP', 'Defense', 'subcommittee', null, null, 'test-committees'),
    ('HSAP01', 'us-house', 'HSAP', 'Agriculture', 'subcommittee', null, null, 'test-committees'),
    ('HSAG', 'us-house', null, 'House Committee on Agriculture', 'house', null, null, 'test-committees'),
    ('ocd-organization/abc', 'in-lower', null, 'Ways and Means', 'committee', null, null, 'test-committees')`;
  await q`insert into public_record.committee_membership (committee_id, person_id, role, party, rank) values
    ('HSAP', 'p-other', 'Ranking Member', 'minority', 1), ('HSAP', 'p-gone', 'Member', 'majority', 2), ('HSAP', 'p-rep', 'Chair', 'majority', 1),
    ('HSAP02', 'p-rep', 'Member', 'majority', 1), ('ocd-organization/abc', 'p-srep', 'chair', null, null)`;
}

describe("a committee", () => {
  test("is given as its source gives it, with its chamber and its subcommittees by name", () => inRolledBackTransaction(async (tx) => {
    await seedCommittees(tx);
    expect(await committeePage("HSAP", tx)).toEqual({
      id: "HSAP", name: "House Committee on Appropriations", chamber: "U.S. House", bodyId: "us-house", parent: null,
      url: "https://example.org/approps", jurisdiction: "Writes the funding bills.", sourceId: "test-committees",
      subcommittees: [{ id: "HSAP01", name: "Agriculture" }, { id: "HSAP02", name: "Defense" }], stateCode: "in",
    });
  }));

  test("names the committee a subcommittee belongs to", () => inRolledBackTransaction(async (tx) => {
    await seedCommittees(tx);
    expect(await committeePage("HSAP02", tx)).toMatchObject({ parent: { id: "HSAP", name: "House Committee on Appropriations" }, subcommittees: [] });
  }));

  test("is found by an Open States id, slash and all", () => inRolledBackTransaction(async (tx) => {
    await seedCommittees(tx);
    expect(await committeePage("ocd-organization/abc", tx)).toMatchObject({ name: "Ways and Means", bodyId: "in-lower" });
  }));

  test("gives its chamber's state code, from the chamber's jurisdiction", () => inRolledBackTransaction(async (tx) => {
    await seedCommittees(tx);
    await tx`insert into public_record.jurisdiction (id, name, type, abbr) values ('ocd-division/country:us/state:ak', 'Alaska', 'state', 'AK')`;
    await tx`insert into public_record.body (id, jurisdiction_id, branch, name) values ('ak-lower', 'ocd-division/country:us/state:ak', 'legislative', 'Alaska House')`;
    await tx`insert into public_record.committee (id, body_id, parent_id, name, classification, url, jurisdiction_text, source_id) values
      ('ocd-organization/ak1', 'ak-lower', null, 'Finance', 'committee', null, null, 'test-committees'),
      ('ocd-organization/joint', null, null, 'Legislative Budget and Audit', 'committee', null, null, 'test-committees')`;
    expect(await committeePage("ocd-organization/ak1", tx)).toMatchObject({ bodyId: "ak-lower", stateCode: "ak" });
    expect(await committeePage("ocd-organization/joint", tx)).toMatchObject({ bodyId: null, stateCode: null });
  }));

  test("is null for an id no committee has", () => inRolledBackTransaction(async (tx) => {
    await seedCommittees(tx);
    expect(await committeePage("nope", tx)).toBeNull();
  }));
});

describe("a committee's members", () => {
  test("are the majority by rank, then the minority by rank, each with their role and their party and seat from their latest term", () => inRolledBackTransaction(async (tx) => {
    await seedCommittees(tx);
    expect(await committeeMembers("HSAP", tx)).toEqual([
      { personId: "p-rep", name: "Rita Rep", role: "Chair", side: "majority", rank: 1, party: "Democrat", place: "IN-7" },
      { personId: "p-gone", name: "Greg Gone", role: "Member", side: "majority", rank: 2, party: "Democrat", place: "IN-7" },
      { personId: "p-other", name: "Olive Otherdistrict", role: "Ranking Member", side: "minority", rank: 1, party: "Republican", place: "IN-5" },
    ]);
  }));
});

describe("a chamber's committees", () => {
  test("are its committees but not their subcommittees, by name, with how many sit on each and how many subcommittees it has", () => inRolledBackTransaction(async (tx) => {
    await seedCommittees(tx);
    expect(await chamberCommittees("us-house", tx)).toEqual([
      { id: "HSAG", name: "House Committee on Agriculture", members: 0, subcommittees: 0 },
      { id: "HSAP", name: "House Committee on Appropriations", members: 3, subcommittees: 2 },
    ]);
  }));
});
