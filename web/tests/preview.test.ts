// What a link to a roll call shows when it is posted: the vote's own words and totals, and a seat for every member counted.
import { describe, expect, test } from "vitest";
import type { VotePage } from "../lib/db/vote.ts";
import { clip, pictureKeeping, PREVIEW_SIZE, votePreview } from "../lib/preview.ts";

const vote = (over: Partial<VotePage> = {}): VotePage => ({
  id: "made-up-1", chamber: "House", congress: 119, session: 2, rollNumber: 300, date: "2026-12-03", time: null,
  question: "On Passage", motion: null, voteType: null, threshold: null, result: "Passed",
  yea: 218, nay: 212, present: 1, notVoting: 4, statedTotals: null, sourceNote: null,
  bill: { id: "b1", identifier: "H.R. 0000", title: "Made-up Act" }, url: null, sourceId: "house-clerk", ...over,
});

describe("a roll call's link preview", () => {
  test("is the shape link cards use", () => {
    expect(PREVIEW_SIZE).toEqual({ width: 1200, height: 630 });
  });

  test("is titled with the bill and the question", () => {
    expect(votePreview(vote()).title).toBe("H.R. 0000: On Passage");
    expect(votePreview(vote({ bill: null })).title).toBe("On Passage");
    expect(votePreview(vote({ bill: null, question: null, motion: "To adjourn" })).title).toBe("To adjourn");
  });

  test("describes the vote with the source's result, the record's totals, the chamber and the day", () => {
    expect(votePreview(vote()).description).toBe("Passed · Yea 218, Nay 212 · House · December 3, 2026");
  });

  test("draws a seat for every member counted: yeas from the left, nays from the right, the rest between", () => {
    const { seats } = votePreview(vote());
    expect(seats).toHaveLength(435);
    expect(seats.filter((s) => s.key === "yea")).toHaveLength(218);
    expect(seats.filter((s) => s.key === "nay")).toHaveLength(212);
    expect(seats.filter((s) => s.key === "none")).toHaveLength(5);
    expect(seats.slice(0, 218).every((s) => s.key === "yea")).toBe(true);
    expect(seats.slice(-212).every((s) => s.key === "nay")).toBe(true);
  });

  test("keeps every seat inside the picture", () => {
    const { seats, seatSize } = votePreview(vote());
    for (const s of seats) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.x + seatSize).toBeLessThanOrEqual(PREVIEW_SIZE.width);
      expect(s.y + seatSize).toBeLessThanOrEqual(PREVIEW_SIZE.height);
    }
  });

  test("differs between two roll calls", () => {
    const one = votePreview(vote()), other = votePreview(vote({ yea: 51, nay: 49, present: 0, notVoting: 0, chamber: "Senate" }));
    expect(other.seats).toHaveLength(100);
    expect(other.description).not.toBe(one.description);
  });

  test("shows no totals and no seats for a vote the source gives no totals for, and says the result is not in our source", () => {
    const bare = votePreview(vote({ yea: null, nay: null, present: null, notVoting: null, result: null }));
    expect(bare.seats).toEqual([]);
    expect(bare.description).toBe("Not in our source · House · December 3, 2026");
  });
});

describe("how long a roll call's picture may be kept", () => {
  test("is a day for a decided vote, by anyone on an open site", () => {
    expect(pictureKeeping(true, "open")).toBe("public, max-age=86400");
  });

  test("is a day for a decided vote behind the password, but only by the browser that gave it, never a shared cache", () => {
    expect(pictureKeeping(true, "password")).toBe("private, max-age=86400");
  });

  test("is not at all for a vote with no result yet", () => {
    expect(pictureKeeping(false, "open")).toBe("no-store");
    expect(pictureKeeping(false, "password")).toBe("no-store");
  });
});

describe("a line too long for the picture", () => {
  const title = "H.R. 0000 · Making appropriations for made-up construction, the Department of Made-up Affairs, and related agencies";

  test("is shortened at the end of a whole word, never inside one", () => {
    expect(clip(title, 70)).toBe("H.R. 0000 · Making appropriations for made-up construction, the…");
    expect(clip(title, 59)).toBe("H.R. 0000 · Making appropriations for made-up construction…");
  });

  test("is left alone when it fits", () => {
    expect(clip("On Passage", 70)).toBe("On Passage");
    expect(clip(title, title.length)).toBe(title);
  });

  test("is cut where it must be when its first word alone is too long", () => {
    expect(clip("Supercalifragilisticexpialidocious", 10)).toBe("Supercali…");
  });
});

