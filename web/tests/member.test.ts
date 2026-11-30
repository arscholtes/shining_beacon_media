// How a member's page words what the record holds.
import { describe, expect, test } from "vitest";
import { flagOf, initials, memberIdFrom, resultText, serviceLine, voteTone } from "../lib/member.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";

describe("a vote's colour", () => {
  test.each([["Yea", "yea"], ["Aye", "yea"], ["Nay", "nay"], ["No", "nay"]])("%s is %s", (option, tone) => {
    expect(voteTone(option)).toBe(tone);
  });

  test.each(["Not Voting", "Present", "Paired Yea", "Paired Nay", "Announced Yea", "Announced Nay"])(
    "%s is not voting's colour: no yea or nay was cast", (option) => {
      expect(voteTone(option)).toBe("nv");
    });

  test("a candidate's name, in an election for Speaker, is neither", () => {
    expect(voteTone("Jeffries")).toBe("other");
  });
});

describe("a vote's result", () => {
  test("is the source's own word", () => {
    expect(resultText("Passed")).toBe("Passed");
  });

  test("says so when the source has none, as Voteview has none before 1989, and is never worked out", () => {
    expect(resultText(null)).toBe("Not in our source");
  });
});

describe("a vote's flag", () => {
  test("says when they voted against a stated position, ahead of breaking with their party", () => {
    expect(flagOf({ saidNotVoted: true, brokeWithParty: true })).toBe("SAID ≠ VOTED");
    expect(flagOf({ saidNotVoted: false, brokeWithParty: true })).toBe("BROKE WITH PARTY");
    expect(flagOf({ saidNotVoted: false, brokeWithParty: false })).toBe("—");
  });
});

describe("the line under a member's name", () => {
  const base = { party: "Democrat", place: "IN-7", firstYear: 2023, lastYear: 2027 };

  test("gives a sitting member's start and next election", () => {
    expect(serviceLine({ ...base, sitting: true, servingSince: "2025-01-03", nextElection: 2026 }))
      .toBe("Democrat · IN-7 · Serving since 2025 · Next election 2026");
  });

  test("gives a member who has left the years they served", () => {
    expect(serviceLine({ ...base, sitting: false, servingSince: null, nextElection: null })).toBe("Democrat · IN-7 · Served 2023–2027");
  });

  test("leaves out a party the record does not give", () => {
    expect(serviceLine({ ...base, party: null, sitting: false, servingSince: null, nextElection: null })).toBe("IN-7 · Served 2023–2027");
  });
});

describe("a member's initials", () => {
  test("stand in for a photo, which the site never shows", () => {
    expect(initials("Rita Rep")).toBe("RR");
    expect(initials("Abraham Lincoln")).toBe("AL");
    expect(initials("Cher")).toBe("C");
  });
});

describe("a member's page", () => {
  test("is built, for any member's id", () => {
    expect(isBuilt("/members/Y000064")).toBe(true);
    expect(plannedPage("/members/Y000064")).toBeNull();
  });
});

describe("a member's id in the address", () => {
  test("is read back from its path segments, plain or encoded, slash and all", () => {
    expect(memberIdFrom(["M001184"])).toBe("M001184");
    expect(memberIdFrom(["ocd-person", "6143aa75-8c8e"])).toBe("ocd-person/6143aa75-8c8e");
    expect(memberIdFrom(["ocd-person%2F6143aa75-8c8e"])).toBe("ocd-person/6143aa75-8c8e");
  });
});
