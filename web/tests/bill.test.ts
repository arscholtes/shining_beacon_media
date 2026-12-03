// How a bill's page words what the record holds.
import { describe, expect, test } from "vitest";
import { congressGovUrl, congressName, partySplit, summaryBlocks } from "../lib/bill.ts";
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

describe("a bill's congress.gov page", () => {
  test("is the address GovInfo gives for a bill of each kind", () => {
    // Each pair is a bill and the legislationUrl GovInfo's bill-status file gives for it, as stored.
    const stored: [string, string][] = [
      ["us-119-hr-9999", "https://www.congress.gov/bill/119th-congress/house-bill/9999"],
      ["us-119-s-999", "https://www.congress.gov/bill/119th-congress/senate-bill/999"],
      ["us-119-hjres-98", "https://www.congress.gov/bill/119th-congress/house-joint-resolution/98"],
      ["us-119-sjres-99", "https://www.congress.gov/bill/119th-congress/senate-joint-resolution/99"],
      ["us-119-hconres-99", "https://www.congress.gov/bill/119th-congress/house-concurrent-resolution/99"],
      ["us-119-sconres-9", "https://www.congress.gov/bill/119th-congress/senate-concurrent-resolution/9"],
      ["us-119-hres-999", "https://www.congress.gov/bill/119th-congress/house-resolution/999"],
      ["us-119-sres-99", "https://www.congress.gov/bill/119th-congress/senate-resolution/99"],
    ];
    expect(stored.map(([id]) => congressGovUrl(id))).toEqual(stored.map(([, url]) => url));
  });

  test("names the Congress as congress.gov does, the 111th to the 113th included", () => {
    expect(congressGovUrl("us-111-hr-1")).toBe("https://www.congress.gov/bill/111th-congress/house-bill/1");
    expect(congressGovUrl("us-108-s-2")).toBe("https://www.congress.gov/bill/108th-congress/senate-bill/2");
  });

  test("is none before the 93rd Congress, where congress.gov's bill records begin", () => {
    expect(congressGovUrl("us-92-hr-1")).toBeNull();
  });
});
