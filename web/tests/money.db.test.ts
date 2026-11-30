// What the Money and elections page reads: the members-elect of the next Congress, and the Senate seats whose terms end
// on a day.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { membersElect, senateSeatsEnding } from "../lib/db/money.ts";
import { IN, inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** The Indiana people (a sitting member re-elected as p-elect's seat changes hands), plus a returning senator and a new one. */
async function seedElect(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.person (id, name) values ('p-newsen', 'Nora Newsen')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date) values
    ('p-other', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Republican', '2027-01-03', '2029-01-03'),
    ('p-newsen', 'us-senate', 'Senator', ${IN}, null, 'Democrat', '2027-01-03', '2033-01-03')`;
}

describe("the members-elect", () => {
  test("are the House and Senate terms that begin on the day, by chamber then seat, each marked new to Congress or returning", () => inRolledBackTransaction(async (tx) => {
    await seedElect(tx);
    expect(await membersElect("2027-01-03", tx)).toEqual([
      { personId: "p-other", name: "Olive Otherdistrict", chamber: "U.S. House", party: "Republican", place: "IN-5", newcomer: false },
      { personId: "p-elect", name: "Erin Elect", chamber: "U.S. House", party: "D", place: "IN-7", newcomer: true },
      { personId: "p-newsen", name: "Nora Newsen", chamber: "U.S. Senate", party: "Democrat", place: "Indiana", newcomer: true },
    ]);
  }));
});

describe("the Senate seats up at an election", () => {
  test("are the Senate terms sitting on the day that end on the given day", () => inRolledBackTransaction(async (tx) => {
    await seedElect(tx);
    // p-sen1's term ends 2029-01-03; p-sen2's in 2031.
    expect(await senateSeatsEnding("2029-01-03", "2027-01-03", tx)).toBe(1);
  }));
});
