// How a committee's page words what the record holds, and the address of a committee.
import { describe, expect, test } from "vitest";
import { officers } from "../lib/committee.ts";
import { committeeHref, isBuilt, plannedPage } from "../lib/routes.ts";

describe("a committee's officers", () => {
  const m = (name: string, role: string | null) => ({ personId: name, name, role, side: null, rank: null, party: null, place: null });

  test("are the members the source gives a role other than member, in the roster's order, in the source's own words", () => {
    expect(officers([m("A", "Chair"), m("B", "Member"), m("C", "Ranking Member"), m("D", null), m("E", "member"), m("F", "vice chair")])
      .map((o) => [o.role, o.name])).toEqual([["Chair", "A"], ["Ranking Member", "C"], ["vice chair", "F"]]);
  });
});

describe("a committee's address", () => {
  test("carries the id as one path segment, slash and all", () => {
    expect(committeeHref("HSAP")).toBe("/committees/HSAP");
    expect(committeeHref("ocd-organization/1cb4f011")).toBe("/committees/ocd-organization%2F1cb4f011");
  });

  test("is a built page", () => {
    expect(isBuilt(committeeHref("ocd-organization/1cb4f011"))).toBe(true);
    expect(plannedPage("/committees/HSAP")).toBeNull();
  });
});
