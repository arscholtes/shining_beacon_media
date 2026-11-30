// Database test helpers.
import { expect } from "vitest";
import { sql } from "../../lib/db/client.ts";

const ROLLBACK = new Error("rollback the fixture");

/**
 * Run `body` in a transaction that is always rolled back, so fixtures never persist.
 * @param body [(tx) => Promise<void>] the test, given the transaction to query through
 * @return [Promise<void>]
 */
export async function inRolledBackTransaction(body: (tx: typeof sql) => Promise<void>): Promise<void> {
  await expect(
    sql.begin(async (tx) => {
      await body(tx as unknown as typeof sql);
      throw ROLLBACK;
    }),
  ).rejects.toBe(ROLLBACK);
}

export const IN = "ocd-division/country:us/state:in";
export const STATEHOUSE = [IN, `${IN}/cd:7`, `${IN}/sldu:46`, `${IN}/sldl:97`];

/** Five sitting Indiana legislators, a member-elect, a member who has left, and a governor, as the collectors store them. */
export async function seedIndiana(q: typeof sql): Promise<void> {
  await q`insert into public_record.jurisdiction (id, name, type, abbr, parent_id) values
    (${IN}, 'Indiana', 'state', 'IN', null), (${IN + "/cd:7"}, 'IN-7', 'congressional_district', 'IN', ${IN}),
    (${IN + "/cd:5"}, 'IN-5', 'congressional_district', 'IN', ${IN}),
    (${IN + "/sldu:46"}, 'Senate 46', 'state_upper_district', 'IN', ${IN}), (${IN + "/sldl:97"}, 'House 97', 'state_lower_district', 'IN', ${IN})`;
  await q`insert into public_record.body (id, jurisdiction_id, branch, name) values
    ('us-house', ${IN}, 'legislative', 'U.S. House'), ('us-senate', ${IN}, 'legislative', 'U.S. Senate'),
    ('in-upper', ${IN}, 'legislative', 'Indiana Senate'), ('in-lower', ${IN}, 'legislative', 'Indiana House'),
    ('in-executive', ${IN}, 'executive', 'Indiana executive')`;
  await q`insert into public_record.person (id, name) values
    ('p-rep', 'Rita Rep'), ('p-sen1', 'Sam Senior'), ('p-sen2', 'Jo Junior'), ('p-ssen', 'Stella State'),
    ('p-srep', 'Hal House'), ('p-elect', 'Erin Elect'), ('p-gone', 'Greg Gone'), ('p-gov', 'Gil Governor'),
    ('p-other', 'Olive Otherdistrict')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date) values
    ('p-rep', 'us-house', 'Representative', ${IN + "/cd:7"}, '7', 'Democrat', '2025-01-03', '2027-01-03'),
    ('p-elect', 'us-house', 'Representative', ${IN + "/cd:7"}, '7', 'D', '2027-01-03', '2029-01-03'),
    ('p-gone', 'us-house', 'Representative', ${IN + "/cd:7"}, '7', 'Democrat', '2023-01-03', '2025-01-03'),
    ('p-other', 'us-house', 'Representative', ${IN + "/cd:5"}, '5', 'Republican', '2025-01-03', '2027-01-03'),
    ('p-sen1', 'us-senate', 'Senator', ${IN}, null, 'Republican', '2023-01-03', '2029-01-03'),
    ('p-sen2', 'us-senate', 'Senator', ${IN}, null, 'Republican', '2025-01-03', '2031-01-03'),
    ('p-ssen', 'in-upper', 'State Senator', ${IN + "/sldu:46"}, '46', 'Democratic', '2020-11-04', null),
    ('p-srep', 'in-lower', 'State Representative', ${IN + "/sldl:97"}, '97', 'Republican', '2024-11-06', null),
    ('p-gov', 'in-executive', 'Governor', ${IN}, null, 'Republican', '2025-01-13', '2029-01-08')`;
}
