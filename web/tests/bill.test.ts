// How a bill's page words what the record holds.
import { describe, expect, test } from "vitest";
import { congressName, partySplit, summaryBlocks } from "../lib/bill.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";

describe("a bill's summary", () => {
  test("keeps the source's paragraphs and list items, as text", () => {
    // the shape of S.Res. 390's summary in the 119th Congress
    expect(summaryBlocks("<p>This resolution</p><ul><li>designates September 2025 as National Voting Rights Month,</li>"
      + "<li>encourages people to uphold the right to vote, and</li></ul>")).toEqual([
      { kind: "p", text: "This resolution" },
      { kind: "li", text: "designates September 2025 as National Voting Rights Month," },
      { kind: "li", text: "encourages people to uphold the right to vote, and" },
    ]);
  });

  test("decodes the source's character entities", () => {
    expect(summaryBlocks("<p>It also &amp; does &quot;another&quot; &#8212; thing&nbsp;now.</p>"))
      .toEqual([{ kind: "p", text: "It also & does \"another\" — thing now." }]);
  });

  test("never carries a script or a style from the source onto our page", () => {
    expect(summaryBlocks("<p>Text</p><script>alert(1)</script><style>p { color: red }</style>")).toEqual([{ kind: "p", text: "Text" }]);
  });

  test("drops a broken tag and keeps the words around it", () => {
    expect(summaryBlocks("<p>Hearing aids for <oaudiologists>everyone</p>")).toEqual([{ kind: "p", text: "Hearing aids for everyone" }]);
  });

  test("is empty when the source gives none", () => {
    expect(summaryBlocks(null)).toEqual([]);
  });
});

describe("a Congress's name", () => {
  test.each([[1, "1st Congress"], [2, "2nd Congress"], [3, "3rd Congress"], [11, "11th Congress"], [112, "112th Congress"], [119, "119th Congress"]])(
    "%i is the %s", (n, name) => {
      expect(congressName(n)).toBe(name);
    });
});

describe("cosponsors by party", () => {
  test("lists Democrats, Republicans and independents first, then any other party by name", () => {
    expect(partySplit({ Republican: 3, Independent: 1, Democrat: 10, Whig: 2 })).toBe("10 D · 3 R · 1 I · 2 Whig");
  });

  test("says when the record gives no party", () => {
    expect(partySplit({})).toBe("");
  });
});

describe("a bill's page", () => {
  test("is built, for any bill's id", () => {
    expect(isBuilt("/bills/us-119-hr-5")).toBe(true);
    expect(plannedPage("/bills/us-119-hr-5")).toBeNull();
  });
});
