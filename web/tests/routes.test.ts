// Every link the site shows goes somewhere: a page that is built, or one that says it is not built yet.
import { describe, expect, test } from "vitest";
import { BRANCHES, FOOTER_COLUMNS, HEADER_LINKS, HEADER_NAV } from "../lib/nav.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";
import { DOCKET, EXPLAINERS, TOP_STORY, WIKI_FEATURE } from "../lib/sample.ts";

const SHOWS = ["yea-or-nay", "the-whip-count", "faithfully-executed", "so-ordered", "the-several-states", "in-congress-assembled"];

const goesSomewhere = (href: string) => isBuilt(href) || plannedPage(href) !== null;

describe("a link on the site", () => {
  const shown = [
    ...HEADER_NAV, ...HEADER_LINKS, ...FOOTER_COLUMNS.flatMap((c) => c.links), ...BRANCHES.flatMap((b) => b.links),
    TOP_STORY, ...DOCKET, ...EXPLAINERS, WIKI_FEATURE,
  ];

  test.each(shown.map((l) => [l.href]))("%s opens a page", (href) => {
    expect(goesSomewhere(href)).toBe(true);
  });

  test("covers the header, the footer and every branch", () => {
    expect(HEADER_NAV.length).toBe(8);
    expect(FOOTER_COLUMNS.map((c) => c.title)).toEqual(["Congress", "The branches", "Shows", "Reference", "You"]);
    expect(BRANCHES.map((b) => b.title)).toEqual(["The Floor", "White House", "Courts", "Statehouses"]);
  });

  test.each(SHOWS)("to the show %s opens a page", (id) => {
    expect(plannedPage(`/shows/${id}`)).not.toBeNull();
  });
});

describe("a page that is not built yet", () => {
  test("is named for what it will be", () => {
    // pages outside the legislature, which is being built
    expect(plannedPage("/white-house")).toEqual({ title: "White House" });
    expect(plannedPage("/courts/cases/22-451")).toEqual({ title: "Case" });
    expect(plannedPage("/wiki")).toEqual({ title: "Congressional Wiki" });
  });

  test("is not offered for an address the site map does not have", () => {
    expect(plannedPage("/nope")).toBeNull();
    expect(plannedPage("/bills")).toBeNull();
    expect(plannedPage("/floor/extra")).toBeNull();
  });

  test("is never a page that is built", () => {
    for (const path of ["/", "/sign-in", "/sign-in/confirm", "/start", "/you"]) {
      expect(isBuilt(path)).toBe(true);
      expect(plannedPage(path)).toBeNull();
    }
  });
});
