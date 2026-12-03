// How the reader tools work out a calendar week and sort a reader's representatives.
import { describe, expect, test } from "vitest";
import { mondayOf, shiftWeek, weekHeading } from "../lib/calendar.ts";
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

  test("is headed for what it is from today: past, this week so far, or still to come", () => {
    expect(weekHeading("2026-11-23", "2026-12-02")).toBe("Everything that happened this week");
    expect(weekHeading("2026-11-30", "2026-12-02")).toBe("This week so far");
    expect(weekHeading("2026-11-30", "2026-12-06")).toBe("This week so far"); // Sunday is still this week
    expect(weekHeading("2026-12-07", "2026-12-06")).toBe("What is scheduled this week");
  });
});

describe("a representative", () => {
  test("sits in Congress or in the statehouse, by the body of their seat, whatever the office is called", () => {
    expect(["us-house", "us-senate"].map(levelOf)).toEqual(["congress", "congress"]);
    expect(["in-upper", "in-lower", "ne-legislature", "dc-legislature"].map(levelOf)).toEqual(Array(4).fill("statehouse"));
  });
});

describe("the reader tools", () => {
  test("are built", () => {
    expect(["/search", "/search?q=border", "/calendar", "/calendar?week=2026-11-16", "/my-reps", "/settings"].every(isBuilt)).toBe(true);
  });
});
