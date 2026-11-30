// How the Courts pages lay out what the record holds.
import { describe, expect, test } from "vitest";
import { benchSeats, stateOf } from "../lib/courts.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";

describe("the bench", () => {
  test("seats the Chief Justice in the middle and the associates alternately outward by seniority, the senior one to the Chief's right", () => {
    // From the audience, the Chief's right is the viewer's left.
    expect(benchSeats(9)).toEqual([7, 5, 3, 1, 0, 2, 4, 6, 8]);
    expect(benchSeats(3)).toEqual([1, 0, 2]);
  });
});

describe("a reader's state", () => {
  test("is the state their districts sit in", () => {
    expect(stateOf(["ocd-division/country:us/state:in/cd:7", "ocd-division/country:us/state:in/sldu:46"])).toBe("ocd-division/country:us/state:in");
    expect(stateOf(["ocd-division/country:us/district:dc/ward:2"])).toBe("ocd-division/country:us/district:dc");
    expect(stateOf(["ocd-division/country:us/territory:pr/municipio:san_juan"])).toBe("ocd-division/country:us/territory:pr");
  });

  test("is unknown when no district is on file", () => {
    expect(stateOf([])).toBeNull();
  });
});

describe("the Courts pages", () => {
  test("are built, and a case's page waits for cases to be loaded", () => {
    expect(["/courts", "/courts/federal", "/courts/federal?circuit=ca7", "/courts/justices/scotus-roberts"].every(isBuilt)).toBe(true);
    expect(plannedPage("/courts/cases/22-451")).toEqual({ title: "Case" });
  });
});
