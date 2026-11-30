// The Explainers page: sample lessons and glossary, each pointing into a page of the site.
import { describe, expect, test } from "vitest";
import { glossaryByLetter } from "../lib/explainers.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";
import { GLOSSARY, LESSONS, TOPICS } from "../lib/sample/explainers.ts";

const goesSomewhere = (href: string) => isBuilt(href) || plannedPage(href) !== null;

describe("the course and topics", () => {
  test.each([...LESSONS, ...TOPICS].map((l) => [l.title, l.href]))("%s points to a page of the site, %s", (_, href) => {
    expect(goesSomewhere(href)).toBe(true);
  });
});

describe("the glossary", () => {
  test("is in alphabetical order, and each term that names a page points to one", () => {
    const terms = GLOSSARY.map((g) => g.term);
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b)));
    expect(GLOSSARY.filter((g) => g.href).every((g) => goesSomewhere(g.href!))).toBe(true);
  });

  test("is grouped by first letter, only the letters that have a term", () => {
    const groups = glossaryByLetter([{ term: "Cloture", text: "" }, { term: "caucus", text: "" }, { term: "Veto", text: "" }]);
    expect(groups.map((g) => [g.letter, g.entries.map((e) => e.term)])).toEqual([["C", ["Cloture", "caucus"]], ["V", ["Veto"]]]);
  });
});

describe("the Explainers page", () => {
  test("is built", () => {
    expect(isBuilt("/explainers")).toBe(true);
  });
});
