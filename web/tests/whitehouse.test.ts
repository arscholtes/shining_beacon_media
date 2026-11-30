// How the White House pages word and lay out what the record holds.
import { describe, expect, test } from "vitest";
import { isBuilt, plannedPage } from "../lib/routes.ts";
import { DEPARTMENTS, cabinetSeats, overrideTone } from "../lib/whitehouse.ts";

describe("the executive departments", () => {
  test("are the fifteen, in the order of succession, each with its short name", () => {
    expect(DEPARTMENTS.map((d) => d.id)).toEqual(["us-dos", "us-treasury", "us-dod", "us-doj", "us-doi", "us-usda", "us-doc", "us-dol",
      "us-hhs", "us-hud", "us-dot", "us-doe", "us-ed", "us-va", "us-dhs"]);
    expect(DEPARTMENTS[0]!.short).toBe("STATE");
  });
});

describe("the Cabinet table", () => {
  test("seats one department per place around the table, the first at the head", () => {
    const seats = cabinetSeats(15);
    expect(seats).toHaveLength(15);
    expect(Math.min(...seats.map((s) => s.top))).toBe(seats[0]!.top);
    expect(seats.every((s) => s.left >= 0 && s.left <= 100 && s.top >= 0 && s.top <= 100)).toBe(true);
  });
});

describe("an override vote", () => {
  test("passed or failed, as the source's action code says", () => {
    expect(["32000", "34000"].map(overrideTone)).toEqual(["passed", "passed"]);
    expect(["33000", "35000"].map(overrideTone)).toEqual(["failed", "failed"]);
  });
});

describe("the White House pages", () => {
  test("are built, and an executive action's page waits for executive actions to be loaded", () => {
    expect(["/white-house", "/white-house/cabinet", "/white-house/cabinet?dept=us-dos", "/rules"].every(isBuilt)).toBe(true);
    expect(plannedPage("/white-house/actions/eo-14000")).toEqual({ title: "Executive action" });
  });
});
