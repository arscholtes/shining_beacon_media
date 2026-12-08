// The header's floor status: the words for what public_record.chamber_status says.
import { describe, expect, test } from "vitest";
import { chamberShape, daysUntil, floorSeating, hemicycle, seatFinder, seatOrder, stateOrder, statusLine, type ChamberStatus } from "../lib/floor.ts";
import { isBuilt } from "../lib/routes.ts";

const house: ChamberStatus = {
  body: "us-house", inSession: false, convenedAt: "2026-11-24T12:00:00", adjournedAt: "2026-11-24T12:03:26",
  nextConveneAt: "2026-11-27T12:00:00", nextIsProForma: null, logAt: null, logSaid: null,
};

describe("the floor status line", () => {
  const before = new Date("2026-11-25T17:00:00Z"); // noon Eastern, two days before the House returns

  test("says when a chamber that is out returns, in the source's own Eastern time", () => {
    expect(statusLine(house, before)).toBe("Not in session. Returns Fri, Nov 27 at 12:00 PM ET.");
  });

  test("marks a pro forma return", () => {
    expect(statusLine({ ...house, nextIsProForma: true }, before)).toBe("Not in session. Returns Fri, Nov 27 at 12:00 PM ET (pro forma).");
  });

  test("says a sitting chamber is in session and since when", () => {
    expect(statusLine({ ...house, inSession: true, convenedAt: "2026-12-01T10:00:01", adjournedAt: null }, before))
      .toBe("In session since 10:00 AM ET, Tue, Dec 1.");
  });

  test("does not invent a return time the source has not given", () => {
    expect(statusLine({ ...house, nextConveneAt: null }, before)).toBe("Not in session. No return time published.");
  });

  test("quotes the Press Gallery's own line when its log has the Senate out before senate.gov's file records it", () => {
    const recess: ChamberStatus = {
      body: "us-senate", inSession: false, convenedAt: "2026-11-17T10:00:00", adjournedAt: "2026-11-17T12:00:00",
      nextConveneAt: null, nextIsProForma: null, logAt: "2026-11-17T12:00:00", logSaid: "The Senate stands in recess until 2:15 p.m.",
    };
    expect(statusLine(recess, new Date("2026-11-17T17:30:00Z"))).toBe("Out since 12:00 PM ET: “The Senate stands in recess until 2:15 p.m.”");
  });

  test("says a Senate sitting known from the log is in session since its first line", () => {
    const sitting: ChamberStatus = {
      body: "us-senate", inSession: true, convenedAt: "2026-12-07T15:00:00", adjournedAt: null, nextConveneAt: null, nextIsProForma: null,
      logAt: "2026-12-07T15:58:00", logSaid: "Senator Wicker spoke on defense spending.",
    };
    expect(statusLine(sitting, new Date("2026-12-07T21:00:00Z"))).toBe("In session since 3:00 PM ET, Mon, Dec 7.");
  });

  test("never shows a return time that has passed as still to come", () => {
    expect(statusLine(house, new Date("2026-11-27T16:59:00Z"))).toBe("Not in session. Returns Fri, Nov 27 at 12:00 PM ET.");
    expect(statusLine(house, new Date("2026-11-27T20:25:00Z"))).toBe("Due back Fri, Nov 27 at 12:00 PM ET; not yet confirmed.");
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

  test("fills each spoke from the front row out, the flat spokes at both ends included", () => {
    for (const [count, rows, size] of [[100, 6, 32], [439, 12, 15]] as const) {
      const radius = (s: { x: number; y: number }) => Math.hypot(s.x + size / 2 - 480, s.y + size / 2 - 440);
      const seats = hemicycle(count, rows, size);
      const outward = (spoke: { x: number; y: number }[]) => spoke.every((s, i) => i === 0 || radius(s) > radius(spoke[i - 1]!));
      expect(outward(seats.slice(0, rows))).toBe(true);
      expect(outward(seats.slice(-rows))).toBe(true);
    }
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

describe("the floor's seats by state", () => {
  const m = (name: string, state: string, admitted: string | null, place: string) => ({ personId: name, name, party: null, place, state, admitted });

  test("run state by state in the order the states joined the Union, then the delegates by their initials", () => {
    const ordered = stateOrder([m("hi", "HI", "1959-08-21", "HI-1"), m("gu", "GU", null, "GU at-large"), m("in", "IN", "1816-12-11", "IN-7"),
      m("de", "DE", "1787-12-07", "DE at-large"), m("as", "AS", null, "AS at-large")]);
    expect(ordered.map((x) => x.state)).toEqual(["DE", "IN", "HI", "AS", "GU"]);
  });

  test("keep a state's seats together, by district number", () => {
    const ordered = stateOrder([m("a", "IN", "1816-12-11", "IN-10"), m("b", "OH", "1803-03-01", "OH-3"), m("c", "IN", "1816-12-11", "IN-2"),
      m("d", "OH", "1803-03-01", "OH-1"), m("e", "IN", "1816-12-11", "IN-9")]);
    expect(ordered.map((x) => x.place)).toEqual(["OH-1", "OH-3", "IN-2", "IN-9", "IN-10"]);
  });

  test("put two states admitted the same day in the order of their initials, and a state's senators by name", () => {
    const ordered = stateOrder([m("Sam Senior", "SD", "1889-11-02", "South Dakota"), m("Jo Junior", "ND", "1889-11-02", "North Dakota"),
      m("Al Able", "SD", "1889-11-02", "South Dakota")]);
    expect(ordered.map((x) => x.name)).toEqual(["Jo Junior", "Al Able", "Sam Senior"]);
  });
});

describe("Find a member", () => {
  const seat = (name: string, place: string, state: string, stateName: string) => ({ name, place, state, stateName });
  const seats = [seat("Pat Hoosier", "IN-7", "IN", "Indiana"), seat("Lee Crossroads", "IN-5", "IN", "Indiana"),
    seat("Dana Statewide", "Indiana", "IN", "Indiana"), seat("Robin Buckeye", "OH-3", "OH", "Ohio"), seat("Quinn Pine", "Maine", "ME", "Maine")];
  const find = (typed: string) => seats.filter(seatFinder(seats, typed)).map((s) => s.name);
  const indiana = ["Pat Hoosier", "Lee Crossroads", "Dana Statewide"];

  test("by two letters that are a state's code finds only that state's seats, not every name with those letters in it", () => {
    expect(find("IN")).toEqual(indiana);
    expect(find(" in ")).toEqual(indiana);
  });

  test("by a state's name finds its seats, in any case", () => {
    expect(find("Indiana")).toEqual(indiana);
    expect(find("indiana")).toEqual(indiana);
  });

  test("by a district finds that district's seat", () => {
    expect(find("IN-7")).toEqual(["Pat Hoosier"]);
  });

  test("by a name finds its member", () => {
    expect(find("robin")).toEqual(["Robin Buckeye"]);
  });

  test("by two letters that are no state's code searches names and places", () => {
    expect(find("ui")).toEqual(["Quinn Pine"]);
  });

  test("with nothing typed finds everyone", () => {
    expect(find("  ")).toHaveLength(seats.length);
  });
});

describe("the floor's seating", () => {
  const m = (name: string, party: string, state: string, admitted: string, place: string) => ({ personId: name, name, party, place, state, admitted });

  test("seats the House and the Senate state by state, each seat with its state's initials", () => {
    const seated = floorSeating("congress", [m("Ada Buckeye", "Democrat", "OH", "1803-03-01", "OH-1"), m("Bo Diamond", "Republican", "DE", "1787-12-07", "DE at-large")]);
    expect(seated.map((s) => [s.name, s.initials])).toEqual([["Bo Diamond", "DE"], ["Ada Buckeye", "OH"]]);
  });

  test("seats a state's own chamber by party, Democrats from the left, with no initials, as the statehouse page does", () => {
    const seated = floorSeating("Indiana", [m("Rae Right", "Republican", "IN", "1816-12-11", "House 1"), m("Dee Left", "Democratic", "IN", "1816-12-11", "House 2")]);
    expect(seated.map((s) => [s.name, s.initials])).toEqual([["Dee Left", null], ["Rae Right", null]]);
  });
});

describe("the floor", () => {
  test("is built, with its chamber and view in the address", () => {
    expect(isBuilt("/floor")).toBe(true);
    expect(isBuilt("/floor?chamber=us-senate&view=list")).toBe(true);
  });
});
