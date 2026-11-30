// When the next federal election is, and which money and preview pages are built.
import { describe, expect, test } from "vitest";
import { nextFederalElection } from "../lib/money.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";

describe("the next federal election", () => {
  test("is the Tuesday after the first Monday in November of an even year, the day itself included", () => {
    expect(nextFederalElection("2026-11-29")).toBe("2028-11-07");
    expect(nextFederalElection("2026-10-01")).toBe("2026-11-03");
    expect(nextFederalElection("2026-11-03")).toBe("2026-11-03");
    expect(nextFederalElection("2027-06-01")).toBe("2028-11-07");
    expect(nextFederalElection("2030-01-01")).toBe("2030-11-05");
  });
});

describe("the Money page", () => {
  test("is built, and a vote's preview waits for whip counts to be loaded", () => {
    expect(isBuilt("/money")).toBe(true);
    expect(plannedPage("/votes/us-119-2-h-327/preview")).toEqual({ title: "Vote preview" });
  });
});
