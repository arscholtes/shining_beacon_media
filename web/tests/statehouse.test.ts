// How the Statehouse page reads a state from its address and lays out a chamber's seats.
import { describe, expect, test } from "vitest";
import { isBuilt } from "../lib/routes.ts";
import { divisionFor, partySeats } from "../lib/statehouse.ts";

describe("a state in the address", () => {
  test("is its two-letter code, for a state, the District or a territory", () => {
    const states = [{ division: "ocd-division/country:us/state:in", name: "Indiana", code: "in" },
      { division: "ocd-division/country:us/district:dc", name: "District of Columbia", code: "dc" }];
    expect(divisionFor("in", states)).toBe("ocd-division/country:us/state:in");
    expect(divisionFor("DC", states)).toBe("ocd-division/country:us/district:dc");
    expect(divisionFor("zz", states)).toBeNull();
  });
});

describe("a chamber's seats", () => {
  test("seat every member, Democrats from the left, coloured by party", () => {
    const m = (personId: string, party: string | null, place: string) => ({ personId, name: personId, party, place, state: "IN", stateName: "Indiana", admitted: "1816-12-11" });
    const seats = partySeats([m("r", "Republican", "House 2"), m("d", "Democratic", "House 1"), m("n", "Nonpartisan", "House 3")]);
    expect(seats.map((s) => [s.personId, s.key])).toEqual([["d", "dem"], ["n", "other"], ["r", "rep"]]);
    expect(seats.every((s) => s.left >= 0 && s.left <= 100 && s.top >= 0 && s.top <= 100)).toBe(true);
  });
});

describe("the Statehouse page", () => {
  test("is built, with its state in the address", () => {
    expect(isBuilt("/statehouse")).toBe(true);
    expect(isBuilt("/statehouse?state=in")).toBe(true);
  });
});
