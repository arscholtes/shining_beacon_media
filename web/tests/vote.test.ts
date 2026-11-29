// How a roll call's page words what the record holds.
import { describe, expect, test } from "vitest";
import { isBuilt, plannedPage } from "../lib/routes.ts";
import { answerGroups, rollLabel, statedTotalsText } from "../lib/vote.ts";

describe("a roll call's members, grouped by answer", () => {
  const m = (name: string, option: string) => ({ personId: name, name, party: null, place: null, option, withParty: null });

  test("go yea, nay, present, not voting, then paired and announced, each group in the source's own word", () => {
    const groups = answerGroups([m("A", "Not Voting"), m("B", "Nay"), m("C", "Yea"), m("D", "Paired Yea"), m("E", "Present"), m("F", "Aye"), m("G", "No")]);
    expect(groups.map((g) => [g.option, g.members.map((x) => x.name)])).toEqual([
      ["Yea", ["C"]], ["Aye", ["F"]], ["Nay", ["B"]], ["No", ["G"]], ["Present", ["E"]], ["Not Voting", ["A"]], ["Paired Yea", ["D"]],
    ]);
  });

  test("in an election, go by the candidates named, most votes first", () => {
    const groups = answerGroups([m("A", "Jeffries"), m("B", "Johnson (LA)"), m("C", "Johnson (LA)"), m("D", "Not Voting")]);
    expect(groups.map((g) => [g.option, g.members.length])).toEqual([["Johnson (LA)", 2], ["Jeffries", 1], ["Not Voting", 1]]);
  });
});

describe("the source's own totals, where they differ from its rows", () => {
  test("are given as the source states them", () => {
    expect(statedTotalsText({ yea: 2, nay: 0, present: 0, not_voting: 0 })).toBe("Yea 2 · Nay 0 · Present 0 · Not voting 0");
    expect(statedTotalsText({ Hastert: 228, Pelosi: 201 })).toBe("Hastert 228 · Pelosi 201");
  });
});

describe("a roll call's label", () => {
  test("gives the chamber's number and session when the source has them", () => {
    expect(rollLabel({ rollNumber: 31, session: 1, congress: 119, chamber: "U.S. House", id: "us-119-1-h-31" }))
      .toBe("Roll call 31 · U.S. House · 119th Congress, 1st session");
  });

  test("gives Voteview's own number for a vote before 1989, which has no chamber's number", () => {
    expect(rollLabel({ rollNumber: null, session: null, congress: 95, chamber: "U.S. House", id: "us-95-h-v2" }))
      .toBe("Voteview’s roll call 2 · U.S. House · 95th Congress");
  });
});

describe("a roll call's page", () => {
  test("is built, for any roll call's id", () => {
    expect(isBuilt("/votes/us-119-1-h-31")).toBe(true);
    expect(plannedPage("/votes/us-119-1-h-31")).toBeNull();
  });
});
