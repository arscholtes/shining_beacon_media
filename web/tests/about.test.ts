// How the About, Sources and Entry types pages word what the record holds.
import { describe, expect, test } from "vitest";
import { ENTRY_TYPES, RECORD_LABELS, recordLabel } from "../lib/about.ts";
import { isBuilt } from "../lib/routes.ts";

describe("what a source gave us", () => {
  test("is named in plain words for every table that records its source", () => {
    expect(Object.keys(RECORD_LABELS).sort()).toEqual(["bill", "body", "committee", "contact", "floor_action", "floor_day", "jurisdiction", "person",
      "person_identifier", "schedule_item", "social_account", "term", "vote_event"]);
    expect(recordLabel("vote_event", 1)).toBe("roll call");
    expect(recordLabel("vote_event", 2)).toBe("roll calls");
  });
});

describe("the entry types", () => {
  test("are the nine the design shows, in its order, the vote and the bill built", () => {
    expect(ENTRY_TYPES.map((e) => e.kind)).toEqual(["video", "article", "vote", "flip", "statement", "bill", "social", "event", "money"]);
    expect(ENTRY_TYPES.filter((e) => e.built).map((e) => e.kind)).toEqual(["vote", "bill"]);
  });
});

describe("the About and Sources pages", () => {
  test("are built", () => {
    expect(["/about", "/sources", "/entries"].every(isBuilt)).toBe(true);
  });
});
