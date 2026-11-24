// A Census geocoder answer becomes the ids the collectors file a reader's legislators under.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { divisionsFrom } from "../lib/districts.ts";

const statehouse = JSON.parse(readFileSync(new URL("./fixtures/geocode-indiana-statehouse.json", import.meta.url), "utf8"));

const answer = (state: string, layers: Record<string, { GEOID: string; BASENAME: string }>) => ({
  result: {
    addressMatches: [{
      geographies: {
        States: [{ STUSAB: state }],
        ...Object.fromEntries(Object.entries(layers).map(([name, row]) => [name, [row]])),
      },
    }],
  },
});

describe("the districts an address is in", () => {
  test("the Indiana Statehouse is in the state, its House district and both statehouse districts", () => {
    expect(divisionsFrom(statehouse)).toEqual([
      "ocd-division/country:us/state:in",
      "ocd-division/country:us/state:in/cd:7",
      "ocd-division/country:us/state:in/sldu:46",
      "ocd-division/country:us/state:in/sldl:97",
    ]);
  });

  test("a state with one House seat is district 0, and a named statehouse district keeps its name", () => {
    expect(divisionsFrom(answer("WY", {
      "120th Congressional Districts": { GEOID: "5600", BASENAME: "Congressional District (at Large)" },
      "2026 State Legislative Districts - Upper": { GEOID: "56008", BASENAME: "8" },
    }))).toEqual(["ocd-division/country:us/state:wy", "ocd-division/country:us/state:wy/cd:0", "ocd-division/country:us/state:wy/sldu:8"]);
    expect(divisionsFrom(answer("MA", {
      "2026 State Legislative Districts - Lower": { GEOID: "25136", BASENAME: "14th Suffolk" },
    }))).toEqual(["ocd-division/country:us/state:ma", "ocd-division/country:us/state:ma/sldl:14th_suffolk"]);
  });

  test("the District of Columbia and the territories are not filed as states", () => {
    expect(divisionsFrom(answer("DC", { "120th Congressional Districts": { GEOID: "1198", BASENAME: "Delegate District (at Large)" } })))
      .toEqual(["ocd-division/country:us/district:dc", "ocd-division/country:us/district:dc/cd:0"]);
    expect(divisionsFrom(answer("PR", {}))).toEqual(["ocd-division/country:us/territory:pr"]);
  });

  test("an address the Census does not know, or matches more than once, is in no district", () => {
    expect(divisionsFrom({ result: { addressMatches: [] } })).toBeNull();
    const twice = answer("IN", {});
    twice.result.addressMatches.push(twice.result.addressMatches[0]!);
    expect(divisionsFrom(twice)).toBeNull();
  });
});
