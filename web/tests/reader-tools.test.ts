// How the reader tools work out a calendar week and sort a reader's representatives.
import { describe, expect, test } from "vitest";
import { mondayOf, shiftWeek } from "../lib/calendar.ts";
import { levelOf } from "../lib/reps.ts";
import { isBuilt } from "../lib/routes.ts";

describe("a calendar week", () => {
  test("starts on the Monday on or before the day", () => {
    expect(mondayOf("2026-11-19")).toBe("2026-11-16");
    expect(mondayOf("2026-11-16")).toBe("2026-11-16");
    expect(mondayOf("2026-11-22")).toBe("2026-11-16");
  });

  test("moves a week at a time", () => {
    expect(shiftWeek("2026-11-16", -1)).toBe("2026-11-09");
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
  });
});

describe("a representative", () => {
  test("sits in Congress or in the statehouse, by the office they hold", () => {
    expect(["Representative", "Senator", "Delegate", "Resident Commissioner"].map((o) => levelOf(o, "us-house"))).toEqual(Array(4).fill("congress"));
    expect(levelOf("Senator", "us-senate")).toBe("congress");
    expect(levelOf("Senator", "in-upper")).toBe("statehouse");
    expect(levelOf("State Representative", "in-lower")).toBe("statehouse");
  });
});

describe("the reader tools", () => {
  test("are built", () => {
    expect(["/search", "/search?q=border", "/calendar", "/calendar?week=2026-11-16", "/my-reps", "/settings"].every(isBuilt)).toBe(true);
  });
});
