// What the Statehouse page reads: the states with sitting legislators, a state's chambers, its statewide officers, and
// the mayors with a current term in it.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { chambers, legislatureStates, mayors, statewideOfficers } from "../lib/db/statehouse.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

const IN = "ocd-division/country:us/state:in";
const NE = "ocd-division/country:us/state:ne";
const KS = "ocd-division/country:us/state:ks";
const INDY = `${IN}/place:indianapolis`;
const CARMEL = `${IN}/place:carmel`;

/** Indiana's two chambers and executive, Nebraska's one chamber, a Kansas chamber with no one in it, and two Indiana
 * mayors, one whose term has ended. */
async function seedStates(q: typeof sql): Promise<void> {
  await q`insert into public_record.jurisdiction (id, name, type) values (${IN}, 'Indiana', 'state'), (${NE}, 'Nebraska', 'state'),
    (${KS}, 'Kansas', 'state'), (${INDY}, 'Indianapolis', 'place'), (${CARMEL}, 'Carmel', 'place'),
    (${IN + "/sldl:1"}, 'House 1', 'state_lower_district'), (${IN + "/sldu:1"}, 'Senate 1', 'state_upper_district'), (${NE + "/sldu:1"}, 'District 1', 'state_upper_district')`;
  await q`insert into public_record.body (id, jurisdiction_id, branch, name, classification) values
    ('in-upper', ${IN}, 'legislative', 'Indiana Senate', 'upper'), ('in-lower', ${IN}, 'legislative', 'Indiana House', 'lower'),
    ('in-executive', ${IN}, 'executive', 'Indiana executive', null), ('ne-legislature', ${NE}, 'legislative', 'Nebraska Legislature', 'unicameral'),
    ('ks-lower', ${KS}, 'legislative', 'Kansas House', 'lower'),
    ('indy-gov', ${INDY}, 'executive', 'City of Indianapolis', null), ('carmel-gov', ${CARMEL}, 'executive', 'City of Carmel', null)`;
  await q`insert into public_record.person (id, name) values ('p-rep', 'Rae Rep'), ('p-sen', 'Sid Senator'), ('p-ne', 'Nell Unicam'),
    ('p-gov', 'Gil Governor'), ('p-ag', 'Ada General'), ('p-lg', 'Lou Lieutenant'), ('p-mayor', 'Mo Mayor'), ('p-was', 'Wes Wasmayor')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, party, start_date, end_date) values
    ('p-rep', 'in-lower', 'State Representative', ${IN + "/sldl:1"}, 'Republican', '2024-11-06', null),
    ('p-sen', 'in-upper', 'State Senator', ${IN + "/sldu:1"}, 'Democratic', '2022-11-09', null),
    ('p-ne', 'ne-legislature', 'Senator', ${NE + "/sldu:1"}, 'Nonpartisan', '2023-01-04', null),
    ('p-ag', 'in-executive', 'Attorney General', ${IN}, 'Republican', '2021-01-11', '2029-01-08'),
    ('p-gov', 'in-executive', 'Governor', ${IN}, 'Republican', '2025-01-13', '2029-01-08'),
    ('p-lg', 'in-executive', 'Lieutenant Governor', ${IN}, 'Republican', '2025-01-13', '2029-01-08'),
    ('p-mayor', 'indy-gov', 'Mayor', ${INDY}, null, null, '2028-01-01'),
    ('p-was', 'carmel-gov', 'Mayor', ${CARMEL}, null, null, '2023-11-07')`;
}

describe("the states", () => {
  test("are those with a legislator sitting on the day, by name, each with its short code", () => inRolledBackTransaction(async (tx) => {
    await seedStates(tx);
    expect(await legislatureStates("2026-11-29", tx)).toEqual([
      { division: IN, name: "Indiana", code: "in" }, { division: NE, name: "Nebraska", code: "ne" },
    ]);
  }));
});

describe("a state's chambers", () => {
  test("are its legislative bodies, the lower first", () => inRolledBackTransaction(async (tx) => {
    await seedStates(tx);
    expect(await chambers(IN, tx)).toEqual([
      { id: "in-lower", name: "Indiana House", classification: "lower" }, { id: "in-upper", name: "Indiana Senate", classification: "upper" },
    ]);
    expect((await chambers(NE, tx)).map((c) => c.id)).toEqual(["ne-legislature"]);
  }));
});

describe("a state's statewide officers", () => {
  test("are those whose term covers the day, the Governor and Lieutenant Governor first, then by office", () => inRolledBackTransaction(async (tx) => {
    await seedStates(tx);
    expect(await statewideOfficers(IN, "2026-11-29", tx)).toEqual([
      { personId: "p-gov", name: "Gil Governor", office: "Governor", party: "Republican", since: "2025-01-13" },
      { personId: "p-lg", name: "Lou Lieutenant", office: "Lieutenant Governor", party: "Republican", since: "2025-01-13" },
      { personId: "p-ag", name: "Ada General", office: "Attorney General", party: "Republican", since: "2021-01-11" },
    ]);
  }));
});

describe("a state's mayors", () => {
  test("are those whose term has not ended by the day, by place; a term that ended is left out", () => inRolledBackTransaction(async (tx) => {
    await seedStates(tx);
    expect(await mayors(IN, "2026-11-29", tx)).toEqual([
      { personId: "p-mayor", name: "Mo Mayor", place: "Indianapolis", until: "2028-01-01" },
    ]);
  }));
});
