// What the White House pages read: who holds the two offices, the bills the view says were sent to the President, the
// vetoes and override votes in the bills' histories, and the executive departments.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { departments, officeHolders, sentToPresident, vetoes } from "../lib/db/whitehouse.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

const US = "ocd-division/country:us";

/** Two presidencies, a vice president, two departments, and four bills: one presented, one vetoed with a failed override,
 * one become law, and one vetoed in an earlier Congress. */
async function seedWhiteHouse(q: typeof sql): Promise<void> {
  await q`insert into public_record.jurisdiction (id, name, type) values (${US}, 'United States', 'country')`;
  await q`insert into public_record.body (id, jurisdiction_id, branch, name) values
    ('us-president', ${US}, 'executive', 'President of the United States'),
    ('us-vice-president', ${US}, 'executive', 'Vice President of the United States'),
    ('us-treasury', ${US}, 'executive', 'Department of the Treasury'), ('us-dos', ${US}, 'executive', 'Department of State'),
    ('us-house', ${US}, 'legislative', 'U.S. House')`;
  await q`insert into public_record.person (id, name) values ('p-pres', 'Pat President'), ('p-old', 'Olga Oldpres'), ('p-vp', 'Vic Vice')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, party, start_date, end_date) values
    ('p-old', 'us-president', 'President', ${US}, 'Whig', '2021-01-20', '2025-01-20'),
    ('p-pres', 'us-president', 'President', ${US}, 'Independent', '2025-01-20', '2029-01-20'),
    ('p-vp', 'us-vice-president', 'Vice President', ${US}, 'Independent', '2025-01-20', '2029-01-20')`;
  await q`insert into public_record.bill (id, body_id, session, identifier, title, short_title, status_text) values
    ('us-119-hr-1', 'us-house', '119', 'H.R. 1', 'A presented bill', null, 'Presented to President.'),
    ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'A vetoed bill', 'Veto Act', 'Failed of passage in House over veto.'),
    ('us-119-hr-3', 'us-house', '119', 'H.R. 3', 'A law', null, 'Became Public Law No: 119-1.'),
    ('us-118-hr-9', 'us-house', '118', 'H.R. 9', 'An older veto', null, 'Vetoed by President.')`;
  await q`insert into public_record.bill_action (bill_id, action_key, date, source_system, description, action_code) values
    ('us-119-hr-1', 'a', '2026-11-24', 'Library of Congress', 'Presented to President.', '28000'),
    ('us-119-hr-2', 'a', '2025-12-18', 'Library of Congress', 'Presented to President.', '28000'),
    ('us-119-hr-2', 'b', '2025-12-29', 'Library of Congress', 'Vetoed by President.', '31000'),
    ('us-119-hr-2', 'c', '2026-01-08', 'Library of Congress', 'Failed of passage in House over veto.', '33000'),
    ('us-119-hr-2', 'd', '2026-01-08', 'House floor actions', 'On passage, the objections of the President notwithstanding.', 'H38310'),
    ('us-119-hr-3', 'a', '2025-06-01', 'Library of Congress', 'Presented to President.', '28000'),
    ('us-119-hr-3', 'b', '2025-06-05', 'Library of Congress', 'Became Public Law No: 119-1.', '36000'),
    ('us-118-hr-9', 'a', '2024-07-01', 'Library of Congress', 'Presented to President.', '28000'),
    ('us-118-hr-9', 'b', '2024-07-11', 'Library of Congress', 'Vetoed by President.', '31000')`;
}

describe("the offices", () => {
  test("are the President and the Vice President whose terms cover the day, with their party and when they began", () => inRolledBackTransaction(async (tx) => {
    await seedWhiteHouse(tx);
    expect(await officeHolders("2026-11-29", tx)).toEqual([
      { office: "President", personId: "p-pres", name: "Pat President", party: "Independent", since: "2025-01-20" },
      { office: "Vice President", personId: "p-vp", name: "Vic Vice", party: "Independent", since: "2025-01-20" },
    ]);
  }));

  test("are held by whoever's term covered an earlier day", () => inRolledBackTransaction(async (tx) => {
    await seedWhiteHouse(tx);
    expect((await officeHolders("2023-05-01", tx)).map((o) => o.personId)).toEqual(["p-old"]);
  }));
});

describe("the bills sent to the President", () => {
  test("are the Congress's bills the bill_status view puts at that step, newest presented first, with the source's latest action", () => inRolledBackTransaction(async (tx) => {
    await seedWhiteHouse(tx);
    expect(await sentToPresident(119, tx)).toEqual([
      { id: "us-119-hr-1", identifier: "H.R. 1", title: "A presented bill", presented: "2026-11-24", latestAction: "Presented to President." },
      { id: "us-119-hr-2", identifier: "H.R. 2", title: "A vetoed bill", presented: "2025-12-18", latestAction: "Failed of passage in House over veto." },
    ]);
  }));
});

describe("the vetoes", () => {
  test("are the bills with a veto in their Library of Congress history, newest first, each with its override votes newest first, in the source's words", () => inRolledBackTransaction(async (tx) => {
    await seedWhiteHouse(tx);
    await tx`insert into public_record.bill_action (bill_id, action_key, date, source_system, description, action_code) values
      ('us-118-hr-9', 'o1', '2024-07-20', 'Library of Congress', 'Passed House over veto.', '32000'),
      ('us-118-hr-9', 'o2', '2024-07-25', 'Library of Congress', 'Failed of passage in Senate over veto.', '35000')`;
    expect(await vetoes(10, tx)).toEqual([
      { id: "us-119-hr-2", identifier: "H.R. 2", title: "A vetoed bill", congress: "119", vetoed: "2025-12-29",
        overrides: [{ date: "2026-01-08", code: "33000", description: "Failed of passage in House over veto." }] },
      { id: "us-118-hr-9", identifier: "H.R. 9", title: "An older veto", congress: "118", vetoed: "2024-07-11",
        overrides: [{ date: "2024-07-25", code: "35000", description: "Failed of passage in Senate over veto." }, { date: "2024-07-20", code: "32000", description: "Passed House over veto." }] },
    ]);
  }));
});

describe("the executive departments", () => {
  test("are the ones the record holds, in the order of succession", () => inRolledBackTransaction(async (tx) => {
    await seedWhiteHouse(tx);
    expect(await departments(tx)).toEqual([
      { id: "us-dos", name: "Department of State" }, { id: "us-treasury", name: "Department of the Treasury" },
    ]);
  }));
});
