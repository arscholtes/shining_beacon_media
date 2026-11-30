// How the Congressional Wiki names its pages and lays out an entry's text.
import { describe, expect, test } from "vitest";
import { isBuilt } from "../lib/routes.ts";
import { congressSlug, paragraphs, readSlug } from "../lib/wiki.ts";

describe("a wiki page's address", () => {
  test("names a Congress by its number, and anything else is an entry", () => {
    expect(congressSlug(29)).toBe("congress-29");
    expect(readSlug("congress-29")).toEqual({ kind: "congress", number: 29 });
    expect(readSlug("civil-rights-act-of-1964")).toEqual({ kind: "entry", id: "civil-rights-act-of-1964" });
    expect(readSlug("congress-0")).toEqual({ kind: "entry", id: "congress-0" });
  });
});

describe("an entry's text", () => {
  test("is paragraphs split on blank lines, as plain text", () => {
    expect(paragraphs("First.\n\nSecond line\nruns on.\n\n\n")).toEqual(["First.", "Second line runs on."]);
  });
});

describe("the Congressional Wiki", () => {
  test("is built", () => {
    expect(["/wiki", "/wiki/congress-29", "/wiki/congress-29?page=2"].every(isBuilt)).toBe(true);
  });
});
