// The header's floor status: the words for what public_record.chamber_status says.
import { describe, expect, test } from "vitest";
import { chamberShape, daysUntil, hemicycle, seatOrder, statusLine, type ChamberStatus } from "../lib/floor.ts";
import { isBuilt } from "../lib/routes.ts";

const house: ChamberStatus = {
  body: "us-house", inSession: false, convenedAt: "2026-11-24T12:00:00", adjournedAt: "2026-11-24T12:03:26",
  nextConveneAt: "2026-11-27T12:00:00", nextIsProForma: null,
};

describe("the floor status line", () => {
  test("says when a chamber that is out returns, in the source's own Eastern time", () => {
    expect(statusLine(house)).toBe("Not in session. Returns Fri, Nov 27 at 12:00 PM ET.");
  });

  test("marks a pro forma return", () => {
    expect(statusLine({ ...house, nextIsProForma: true })).toBe("Not in session. Returns Fri, Nov 27 at 12:00 PM ET (pro forma).");
  });

  test("says a sitting chamber is in session and since when", () => {
    expect(statusLine({ ...house, inSession: true, convenedAt: "2026-12-01T10:00:01", adjournedAt: null }))
      .toBe("In session since 10:00 AM ET, Tue, Dec 1.");
  });

  test("does not invent a return time the source has not given", () => {
    expect(statusLine({ ...house, nextConveneAt: null })).toBe("Not in session. No return time published.");
  });
});

describe("the countdown to a Congress", () => {
  test("counts whole days to its first day", () => {
    expect(daysUntil("2027-01-03", "2026-11-25")).toBe(39);
    expect(daysUntil("2027-01-03", "2027-01-03")).toBe(0);
  });

  test("is never negative once the day has passed", () => {
    expect(daysUntil("2027-01-03", "2027-02-01")).toBe(0);
  });
});

describe("the seat map", () => {
  test("has one seat for every member, in the design's half circle, left to right", () => {
    const seats = hemicycle(439, 12, 15);
    expect(seats).toHaveLength(439);
    expect(seats.every((s) => s.x >= 0 && s.x <= 960 && s.y >= 0 && s.y <= 520)).toBe(true);
    expect(seats[0]!.x).toBeLessThan(seats[seats.length - 1]!.x);
  });

  test("takes its rows and seat size from the chamber's size, as the design does", () => {
    expect(chamberShape(439)).toEqual({ rows: 12, seat: 15 });
    expect(chamberShape(100)).toEqual({ rows: 6, seat: 32 });
    expect(chamberShape(49)).toEqual({ rows: 4, seat: 42 });
    expect(hemicycle(49, 4, 42)).toHaveLength(49);
  });

  test("seats Democrats from the left, then every other party, then Republicans, each by seat", () => {
    const m = (name: string, party: string | null, place: string) => ({ personId: name, name, party, place });
    const ordered = seatOrder([m("a", "Republican", "IN-5"), m("b", "Democrat", "IN-10"), m("c", "Independent", "VT"),
      m("d", "Democrat", "IN-7"), m("e", "Libertarian", "MI-3"), m("f", null, "IN-2")]);
    expect(ordered.map((x) => x.name)).toEqual(["d", "b", "f", "e", "c", "a"]);
  });
});

describe("the floor", () => {
  test("is built, with its chamber and view in the address", () => {
    expect(isBuilt("/floor")).toBe(true);
    expect(isBuilt("/floor?chamber=us-senate&view=list")).toBe(true);
  });
});
