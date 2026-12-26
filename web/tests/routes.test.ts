// Every link the site shows goes somewhere: a page that is built, or one that says it is not built yet. The site map
// says which, and it agrees with the pages that exist.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import type { Show } from "../lib/db/record.ts";
import { BRANCHES, footerColumns, HEADER_LINKS, HEADER_NAV } from "../lib/nav.ts";
import { committeeHome, isBuilt, pageNumber, plannedPage, SITE_MAP } from "../lib/routes.ts";

const SHOWS = ["yea-or-nay", "the-whip-count", "faithfully-executed", "so-ordered", "the-several-states", "among-nations", "in-congress-assembled"];
/** The lineup as shows() gives it, in the order every show board lists them. */
const LINEUP: Show[] = SHOWS.map((id) => ({ id, name: `Show ${id}`, covers: "What it covers", published: false }));
const APP = fileURLToPath(new URL("../app/", import.meta.url));

const goesSomewhere = (href: string) => isBuilt(href) || plannedPage(href) !== null;
/** @return [string] an address the pattern matches: "x" for each `:name` segment, "x/y" for each `:name*` run of segments */
const example = (pattern: string) => pattern.replace(/:[a-z]+\*/g, "x/y").replace(/:[a-z]+/g, "x");
/** @return [string] the page file Next serves for the pattern, `:name` being a `[name]` folder and `:name*` a `[...name]` one */
const pageFile = (pattern: string) =>
  `${APP}${pattern.slice(1).replace(/:([a-z]+)\*/g, "[...$1]").replace(/:([a-z]+)/g, "[$1]")}${pattern === "/" ? "" : "/"}page.tsx`;

describe("the site map", () => {
  test("names each address once", () => {
    const patterns = SITE_MAP.map(([pattern]) => pattern);
    expect(new Set(patterns).size).toBe(patterns.length);
  });

  test.each(SITE_MAP.map(([pattern, , status]) => [pattern, status]))("%s is %s, and a page file exists exactly when it is built", (pattern, status) => {
    expect(existsSync(pageFile(pattern))).toBe(status === "built");
  });
});

describe("a link on the site", () => {
  const shown = [
    ...HEADER_NAV, ...HEADER_LINKS, ...footerColumns(LINEUP).flatMap((c) => c.links), ...BRANCHES.flatMap((b) => b.links),
  ];

  test.each(shown.map((l) => [l.href]))("%s opens a page", (href) => {
    expect(goesSomewhere(href)).toBe(true);
  });

  // An anchored link goes to a page that takes no id, so its page is app/<path>/page.tsx, which must give the section that id.
  test.each(shown.filter((l) => l.href.includes("#")).map((l) => [l.href]))("%s lands on its section", (href) => {
    const [path, anchor] = href.split("#");
    const page = readFileSync(fileURLToPath(new URL(`../app${path}/page.tsx`, import.meta.url)), "utf8");
    expect(page).toContain(`id="${anchor}"`);
  });

  // The front page's docket, carousel and wiki panel link to these kinds of page, with ids from the record.
  test.each([["/floor"], ["/calendar"], ["/wiki/congress-120"], ["/articles/us-119-2-h-332-franklin"]])("the front page's %s opens a page", (href) => {
    expect(goesSomewhere(href)).toBe(true);
  });

  test("covers the header, the footer and every branch", () => {
    expect(HEADER_NAV.length).toBe(9);
    expect(footerColumns(LINEUP).map((c) => c.title)).toEqual(["Congress", "The branches", "Shows", "Reference", "You"]);
    expect(BRANCHES.map((b) => b.title)).toEqual(["The Floor", "White House", "Courts", "Statehouses"]);
  });

  test("the header's sixth tab is the World desk, between Statehouses and Shows, as the Header board has it", () => {
    expect(HEADER_NAV[5]).toEqual({ kicker: "Art. VI", label: "World", href: "/world" });
    expect(HEADER_NAV.map((n) => n.label).slice(4, 7)).toEqual(["Statehouses", "World", "Shows"]);
  });

  test("the header's top strip is the Header board's four, the War Monitor being reached through the World tab", () => {
    expect(HEADER_LINKS.map((l) => l.label)).toEqual(["Capitol live", "Calendar", "My reps", "Search"]);
  });

  test("the footer's Shows column is the lineup it is given, in its order, and nothing else", () => {
    const column = footerColumns(LINEUP).find((c) => c.title === "Shows");
    expect(column?.links).toEqual(LINEUP.map((s) => ({ label: s.name, href: `/shows/${s.id}` })));
  });

  test("the footer's branches end with the World desk, and Capitol live is reference, as the Footer board has them", () => {
    const columns = footerColumns(LINEUP);
    expect(columns.find((c) => c.title === "The branches")?.links.at(-1)).toEqual({ label: "World and war powers", href: "/world" });
    expect(columns.find((c) => c.title === "Reference")?.links.map((l) => l.label)).toEqual([
      "Congressional Wiki", "Explainers", "Capitol live", "Search", "About and standards", "Sources and methods",
    ]);
  });

  test.each(SHOWS)("to the show %s opens a page", (id) => {
    expect(goesSomewhere(`/shows/${id}`)).toBe(true);
  });
});

describe("a page that is not built yet", () => {
  test.each(SITE_MAP.filter(([, , status]) => status === "planned").map(([pattern, title]) => [pattern, title]))(
    "%s is named %s, and is not built", (pattern, title) => {
      expect(plannedPage(example(pattern))).toEqual({ title });
      expect(isBuilt(example(pattern))).toBe(false);
    });

  test("is not offered for an address the site map does not have", () => {
    expect(plannedPage("/nope")).toBeNull();
    expect(plannedPage("/bills")).toBeNull();
    expect(plannedPage("/floor/extra")).toBeNull();
  });
});

describe("a page that is built", () => {
  test.each(SITE_MAP.filter(([, , status]) => status === "built").map(([pattern]) => [pattern]))(
    "%s is never offered as not built", (pattern) => {
      expect(isBuilt(example(pattern))).toBe(true);
      expect(isBuilt(`${example(pattern)}?a=1#b`)).toBe(true);
      expect(plannedPage(example(pattern))).toBeNull();
    });
});

describe("a member's page", () => {
  test("is built for an id with a slash in it, as Open States ids have", () => {
    expect(isBuilt("/members/ocd-person/6143aa75-8c8e-4e34-9c6c-810169a81333")).toBe(true);
    expect(isBuilt("/members/M001184")).toBe(true);
    expect(plannedPage("/members/ocd-person/6143aa75")).toBeNull();
  });
});

describe("a committee's breadcrumb", () => {
  test("goes to the floor's committees for a chamber the floor shows", () => {
    expect(committeeHome("us-house", "us")).toBe("/floor#committees");
    expect(committeeHome("us-senate", "us")).toBe("/floor?chamber=us-senate#committees");
    expect(committeeHome("in-lower", "in")).toBe("/floor?chamber=in-lower#committees");
  });

  test("goes to the chamber on the statehouse page for any other state's chamber", () => {
    expect(committeeHome("ak-lower", "ak")).toBe("/statehouse?state=ak&chamber=ak-lower");
  });

  test("goes nowhere for a committee with no chamber", () => {
    expect(committeeHome(null, null)).toBeNull();
  });
});

describe("a page number in an address", () => {
  test.each([
    [undefined, 1], ["", 1], ["abc", 1], ["0", 1], ["-3", 1], ["3", 3], ["2.7", 2],
    ["10000", 10_000], ["10001", 10_000], ["1e20", 10_000], ["Infinity", 10_000],
  ])("%s is page %s", (raw, page) => {
    expect(pageNumber(raw)).toBe(page);
  });
});
