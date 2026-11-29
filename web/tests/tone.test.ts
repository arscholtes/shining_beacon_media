// The colour a vote or a party is drawn in. The words always stay the source's.
import { describe, expect, test } from "vitest";
import { optionTone, partyRing } from "../lib/tone.ts";

describe("a vote's colour", () => {
  test("is the yea colour for Yea and Aye, the nay colour for Nay and No", () => {
    expect(["Yea", "Aye"].map(optionTone)).toEqual(["yea", "yea"]);
    expect(["Nay", "No"].map(optionTone)).toEqual(["nay", "nay"]);
  });

  test("is neutral for anything else the source records, such as a name in a Speaker election", () => {
    expect(["Not Voting", "Present", "Jeffries", "Johnson (LA)"].map(optionTone)).toEqual(["none", "none", "none", "none"]);
  });
});

describe("an avatar ring", () => {
  test("takes the party's colour however the source spells the party", () => {
    expect(["Democrat", "D", "Democratic", "Democratic-Farmer-Labor", "Democratic/Working Families"].map(partyRing)).toEqual(Array(5).fill("dem"));
    expect(["Republican", "R", "Republican/Conservative"].map(partyRing)).toEqual(Array(3).fill("rep"));
  });

  test("is the third colour for every other party and for none", () => {
    expect(["Independent", "Libertarian", "Nonpartisan", "Forward", null].map(partyRing)).toEqual(Array(5).fill("other"));
  });
});
