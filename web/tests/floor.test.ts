// The header's floor status: the words for what public_record.chamber_status says.
import { describe, expect, test } from "vitest";
import { daysUntil, statusLine, type ChamberStatus } from "../lib/floor.ts";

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
