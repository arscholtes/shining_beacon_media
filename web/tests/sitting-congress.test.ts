// The day a new Congress begins, no later one is on record yet: a page that worked back from the next one would stop.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const APP = new URL("../app/", import.meta.url);

describe("a page that names the sitting Congress", () => {
  test("asks for it, and never works it out from the next one", () => {
    for (const file of readdirSync(APP, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"))) {
      expect(readFileSync(new URL(file, APP), "utf8"), file).not.toMatch(/next\.number - 1/);
    }
    for (const page of ["floor/page.tsx", "white-house/page.tsx"]) expect(readFileSync(new URL(page, APP), "utf8"), page).toContain("sittingCongress(today)");
  });
});
