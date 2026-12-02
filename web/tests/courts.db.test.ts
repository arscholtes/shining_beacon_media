// What the Courts pages read: the justices sitting on a day, one justice's service, and the courts of appeals with the
// states each covers.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { bench, circuits, justice } from "../lib/db/courts.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

const US = "ocd-division/country:us";

/** A Chief Justice, a sitting and a retired associate justice, and three courts of appeals, two covering states. */
async function seedCourts(q: typeof sql): Promise<void> {
  await q`insert into public_record.jurisdiction (id, name, type) values (${US}, 'United States', 'country'),
    (${US + "/state:in"}, 'Indiana', 'state'), (${US + "/state:il"}, 'Illinois', 'state'), (${US + "/district:dc"}, 'District of Columbia', 'federal_district')`;
  await q`insert into public_record.body (id, jurisdiction_id, branch, name, classification) values
    ('scotus', ${US}, 'judicial', 'Supreme Court of the United States', null),
    ('ca7', ${US}, 'judicial', 'U.S. Court of Appeals for the 7th Circuit', 'appeals'),
    ('ca10', ${US}, 'judicial', 'U.S. Court of Appeals for the 10th Circuit', 'appeals'),
    ('cadc', ${US}, 'judicial', 'U.S. Court of Appeals for the D.C. Circuit', 'appeals')`;
  await q`insert into public_record.court_coverage (body_id, jurisdiction_id) values
    ('ca7', ${US + "/state:in"}), ('ca7', ${US + "/state:il"}), ('cadc', ${US + "/district:dc"})`;
  await q`insert into public_record.person (id, name) values ('j-chief', 'Carla Chief'), ('j-assoc', 'Abe Associate'), ('j-gone', 'Ruth Retired')`;
  await q`insert into public_record.term (person_id, body_id, office, jurisdiction_id, start_date, end_date, appointed_by) values
    ('j-gone', 'scotus', 'Associate Justice', ${US}, '1990-01-01', '2020-06-30', 'A. President'),
    ('j-assoc', 'scotus', 'Associate Justice', ${US}, '2010-08-07', null, 'B. President'),
    ('j-chief', 'scotus', 'Chief Justice', ${US}, '2015-09-29', null, null)`;
}

describe("the bench", () => {
  test("is the justices whose term covers the day, the Chief Justice first, then by seniority", () => inRolledBackTransaction(async (tx) => {
    await seedCourts(tx);
    expect(await bench("2026-11-29", tx)).toEqual([
      { personId: "j-chief", name: "Carla Chief", office: "Chief Justice", since: "2015-09-29", appointedBy: null },
      { personId: "j-assoc", name: "Abe Associate", office: "Associate Justice", since: "2010-08-07", appointedBy: "B. President" },
    ]);
  }));

  test("on an earlier day includes the justice who has since retired", () => inRolledBackTransaction(async (tx) => {
    await seedCourts(tx);
    expect((await bench("2012-01-01", tx)).map((j) => j.personId)).toEqual(["j-gone", "j-assoc"]);
  }));
});

describe("a justice", () => {
  test("is their latest seat on the Court, with when it ended", () => inRolledBackTransaction(async (tx) => {
    await seedCourts(tx);
    expect(await justice("j-gone", tx)).toEqual({
      personId: "j-gone", name: "Ruth Retired", office: "Associate Justice", since: "1990-01-01", until: "2020-06-30", appointedBy: "A. President",
      portrait: null,
    });
  }));

  test("carries the portrait the store picks for them, as a member's profile does", () => inRolledBackTransaction(async (tx) => {
    await seedCourts(tx);
    await tx`insert into public_record.source (id, name, url) values ('wikimedia-commons', 'Wikimedia Commons', 'https://commons.wikimedia.org/')`;
    await tx`insert into public_record.portrait (person_id, source_id, file, url, page_url, license, license_url, author, attribution_required) values
      ('j-gone', 'wikimedia-commons', 'Ruth Retired.jpg', 'https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/Ruth%20Retired.jpg&width=450',
       'https://commons.wikimedia.org/wiki/File:Ruth_Retired.jpg', 'Public domain', null, 'Supreme Court of the United States', false)`;
    expect((await justice("j-gone", tx))!.portrait).toEqual({
      sourceId: "wikimedia-commons", url: "https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/Ruth%20Retired.jpg&width=450",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Ruth_Retired.jpg", license: "Public domain", licenseUrl: null,
      author: "Supreme Court of the United States",
    });
  }));

  test("is null for a person who never sat on the Court", () => inRolledBackTransaction(async (tx) => {
    await seedCourts(tx);
    expect(await justice("nobody", tx)).toBeNull();
  }));
});

describe("the courts of appeals", () => {
  test("are the numbered circuits in order, then the D.C. Circuit, each with the states it covers by name", () => inRolledBackTransaction(async (tx) => {
    await seedCourts(tx);
    expect(await circuits(tx)).toEqual([
      { id: "ca7", name: "U.S. Court of Appeals for the 7th Circuit", states: [{ id: `${US}/state:il`, name: "Illinois" }, { id: `${US}/state:in`, name: "Indiana" }] },
      { id: "ca10", name: "U.S. Court of Appeals for the 10th Circuit", states: [] },
      { id: "cadc", name: "U.S. Court of Appeals for the D.C. Circuit", states: [{ id: `${US}/district:dc`, name: "District of Columbia" }] },
    ]);
  }));
});
