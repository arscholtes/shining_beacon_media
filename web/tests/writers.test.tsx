// A writer's draft as the editor reads it: the article's card as the site's index would show it, the full article, and
// the fact sheet it was written from. The label says an AI wrote the draft, and names an editor only once one has edited it.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ArticleCard } from "../components/EntryCard.tsx";
import { draftPage } from "../lib/draft-page.ts";
import { articleLabel, WRITERS, type Draft, type FactSheet } from "../lib/writers.ts";

const draft: Draft = {
  writer: "franklin", headline: "A made-up bill fails by a hair", summary: "One yea and one nay settle nothing.",
  body: "The House voted on a made-up bill.\n\nIt failed, <b>1</b> to 1.",
  sources: [{ says: "It failed, 1 to 1", fact: "result" }],
};
const sheet: FactSheet = {
  story: { kind: "roll_call", id: "made-up-vote" },
  facts: [{ id: "result", label: "The result, in the source's word", value: "Failed", source: "https://example.org/roll001.xml" },
    { id: "yea", label: "Yeas", value: 1, source: "https://example.org/roll001.xml" }],
  people: [{ name: "Made-up Member", party: null, place: null, answer: "Yea" }],
};

describe("the label on a writer's article", () => {
  test("says an AI wrote the draft, in whose style, and from what", () => {
    expect(articleLabel("franklin", null)).toBe("Drafted by an AI writer in the style of Benjamin Franklin, from the public record.");
  });

  test("names the editor once a person has edited it, and never before", () => {
    expect(articleLabel("twain", "A. Made-up Editor")).toBe("Drafted by an AI writer in the style of Mark Twain, from the public record. Edited by A. Made-up Editor.");
    expect(articleLabel("twain", null)).not.toContain("Edited");
  });

  test("exists for each of the ten writers", () => {
    expect(Object.keys(WRITERS).sort()).toEqual(
      ["addams", "bly", "douglass", "franklin", "lincoln", "madison", "muir", "twain", "wells", "whitman"]);
  });
});

describe("an article's card", () => {
  const card = renderToStaticMarkup(<ArticleCard article={{ ...draft, editor: null }} />);

  test("shows the headline, the summary and the label", () => {
    expect(card).toContain("A made-up bill fails by a hair");
    expect(card).toContain("One yea and one nay settle nothing.");
    expect(card).toContain(articleLabel("franklin", null));
  });

  test("is drawn as the site's other cards are", () => {
    expect(card).toMatch(/^<article class="entry/);
  });
});

describe("a draft's page", () => {
  const page = draftPage(draft, sheet, ["The number 9 is not on the fact sheet."], "body { color: red }");

  test("is a whole page that needs nothing from the network", () => {
    expect(page).toMatch(/^<!doctype html>/i);
    expect(page).toContain("</body>");
    expect(page).toContain("body { color: red }");
    expect(page).not.toMatch(/<(?:link|script)[^>]+(?:href|src)="https?:/);
  });

  test("shows the card first, then the full article, then the fact sheet", () => {
    const card = page.indexOf('<article class="entry'), article = page.indexOf('id="article"'), facts = page.indexOf('id="fact-sheet"');
    expect(card).toBeGreaterThan(-1);
    expect(article).toBeGreaterThan(card);
    expect(facts).toBeGreaterThan(article);
  });

  test("gives the article one paragraph per paragraph, and shows the writer's text as text", () => {
    expect(page).toContain("<p>The House voted on a made-up bill.</p>");
    expect(page).toContain("&lt;b&gt;1&lt;/b&gt;");
  });

  test("lists each fact with the link to its source, and each member's answer", () => {
    expect(page).toContain('href="https://example.org/roll001.xml"');
    expect(page).toContain("Failed");
    expect(page).toContain("Made-up Member");
  });

  test("puts what the checker found above everything else", () => {
    expect(page.indexOf("The number 9 is not on the fact sheet.")).toBeLessThan(page.indexOf('<article class="entry'));
    expect(draftPage(draft, sheet, [], "")).toContain("The checker found nothing");
  });
});

describe.each(Object.entries(WRITERS))("the writer file for %s", (key, person) => {
  const file = () => readFileSync(`../.claude/agents/writer-${key}.md`, "utf8");

  test("carries the rules every writer shares, word for word", () => {
    expect(file()).toContain(readFileSync("../docs/writers/rules.md", "utf8").trim());
  });

  test("is named for its key and says whose style it writes in", () => {
    expect(file()).toMatch(new RegExp(`^---\\nname: writer-${key}\\n`));
    expect(file()).toContain(person);
  });

  test("may read files and use no other tool, so it has no web to take a fact from", () => {
    expect(file()).toMatch(/^tools: Read$/m);
  });
});
