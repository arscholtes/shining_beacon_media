// The On air pages and where a reader can watch the floor.
import { describe, expect, test } from "vitest";
import { FEEDS } from "../lib/onair.ts";
import { isBuilt } from "../lib/routes.ts";

describe("the raw floor feeds", () => {
  test("are the chambers' own and C-SPAN's, each named for whose feed it is and opened on their site", () => {
    expect(FEEDS.map((f) => f.by)).toEqual(["Office of the Clerk", "Senate Recording Studio", "C-SPAN"]);
    expect(FEEDS.every((f) => f.url.startsWith("https://"))).toBe(true);
  });
});

describe("the On air pages", () => {
  test("are built", () => {
    expect(["/shows", "/shows/yea-or-nay", "/live", "/capitol-live"].every(isBuilt)).toBe(true);
  });
});
