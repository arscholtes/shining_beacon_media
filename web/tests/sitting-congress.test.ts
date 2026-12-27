// The day a new Congress begins, no later one is on record yet: a page that worked back from the next one would stop.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { noBillText, oldVoteText } from "../lib/floor.ts";

const APP = new URL("../app/", import.meta.url);

describe("a page that names the sitting Congress", () => {
  test("asks for it, and never works it out from the next one", () => {
    for (const file of readdirSync(APP, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"))) {
      expect(readFileSync(new URL(file, APP), "utf8"), file).not.toMatch(/next\.number - 1/);
    }
    for (const page of ["floor/page.tsx", "white-house/page.tsx"]) expect(readFileSync(new URL(page, APP), "utf8"), page).toContain("sittingCongress(today)");
  });
});

describe("the Floor in a Congress's first days", () => {
  const begun = { number: 120, startDate: "2027-01-03" };

  test("says when the latest roll call was the last Congress's, so its counts do not pass for the whole vote", () => {
    expect(oldVoteText("2026-12-21", begun)).toBe("This chamber has held no roll call in the 120th Congress yet. This one was taken before it began, so only members who served in both have an answer here.");
    expect(oldVoteText("2027-01-03", begun)).toBeNull();
    expect(oldVoteText("2027-02-09", begun)).toBeNull();
  });

  test("says there are no bills yet, and names a search only when there was one", () => {
    expect(noBillText(120, "")).toBe("No bill of the 120th Congress is on record yet.");
    expect(noBillText(120, "dental")).toBe("No bill of the 120th Congress matches “dental”.");
  });

  test("the page uses both", () => {
    const floor = readFileSync(new URL("floor/page.tsx", APP), "utf8");
    expect(floor).toContain("oldVoteText(latest.date, sitting)");
    expect(floor).toContain("noBillText(congress, search)");
  });
});
