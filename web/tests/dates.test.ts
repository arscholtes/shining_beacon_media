// The site's "today" is the date in Eastern time, where Congress sits, not the server's UTC date.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { easternStamp, easternToday } from "../lib/dates.ts";

const WEB = fileURLToPath(new URL("../", import.meta.url));

/** @return [string[]] every TypeScript source file under the folder */
function sources(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("the time in Eastern", () => {
  test("is written as the floor sources write theirs, in standard and daylight time", () => {
    expect(easternStamp(new Date("2026-12-02T20:25:07Z"))).toBe("2026-12-02T15:25:07");
    expect(easternStamp(new Date("2026-07-01T03:59:59Z"))).toBe("2026-06-30T23:59:59");
  });
});

describe("today", () => {
  test("is still the evening before in Eastern time when UTC has passed midnight, in standard time", () => {
    expect(easternToday(new Date("2026-11-30T03:00:00Z"))).toBe("2026-11-29");
    expect(easternToday(new Date("2026-11-30T04:59:59Z"))).toBe("2026-11-29");
    expect(easternToday(new Date("2026-11-30T05:00:00Z"))).toBe("2026-11-30");
  });

  test("turns over at 04:00 UTC in daylight time", () => {
    expect(easternToday(new Date("2026-07-01T03:59:59Z"))).toBe("2026-06-30");
    expect(easternToday(new Date("2026-07-01T04:00:00Z"))).toBe("2026-07-01");
  });

  test("is never worked out as the UTC date anywhere in the site", () => {
    const utc = ["app", "components", "lib"].flatMap((f) => sources(join(WEB, f)))
      .filter((path) => readFileSync(path, "utf8").includes("new Date().toISOString()"));
    expect(utc.map((p) => p.slice(WEB.length))).toEqual([]);
  });
});
