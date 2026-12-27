// A published article as a reader sees it: the article under its label, what each line rests on, and the fact sheet
// with a link to the source of every fact. Its card links to it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ArticleView, WithdrawnArticleView } from "../components/ArticleView.tsx";
import { ArticleCard } from "../components/EntryCard.tsx";
import { articlePreview } from "../lib/preview.ts";
import { SITE_MAP } from "../lib/routes.ts";
import { articleLabel } from "../lib/writers.ts";

const article = {
  id: "made-up-vote-franklin", writer: "franklin" as const, headline: "A made-up bill fails by a hair", summary: "One yea and one nay settle nothing.",
  body: "The House voted on a made-up bill.\n\nIt failed, <b>1</b> to 1.", editor: null, published: "2026-09-02",
  sources: [{ says: "It failed, 1 to 1", fact: "result" }],
  sheet: { story: { kind: "roll_call", id: "made-up-vote" },
    facts: [{ id: "result", label: "The result, in the source's word", value: "Failed", source: "https://example.org/roll001.xml" },
      { id: "yea", label: "Yeas", value: 1, source: "https://example.org/roll001.xml" }],
    people: [{ name: "Made-up Member", party: null, place: null, answer: "Yea" }] },
};

describe("a published article", () => {
  const page = renderToStaticMarkup(<ArticleView article={article} />);

  test("opens with its headline, the day it was published and the label saying an AI drafted it", () => {
    expect(page).toContain("<h1>A made-up bill fails by a hair</h1>");
    expect(page).toContain("Sep 2, 2026");
    expect(page).toContain(articleLabel("franklin", null));
  });

  test("names the editor when one changed the text", () => {
    expect(renderToStaticMarkup(<ArticleView article={{ ...article, editor: "A. Made-up Editor" }} />)).toContain("Edited by A. Made-up Editor.");
  });

  test("sets each paragraph apart and shows markup in the text as text", () => {
    expect(page).toContain("<p>The House voted on a made-up bill.</p>");
    expect(page).toContain("<p>It failed, &lt;b&gt;1&lt;/b&gt; to 1.</p>");
  });

  test("says what each line rests on, by the fact's label", () => {
    expect(page).toContain("It failed, 1 to 1");
    expect(page).toMatch(/It failed, 1 to 1[^]*?The result, in the source&#x27;s word/);
  });

  test("gives every fact on its sheet with a link to its source", () => {
    expect(page.match(/href="https:\/\/example.org\/roll001.xml"/g)?.length).toBe(2);
    expect(page).toContain("Failed");
    expect(page).toContain('href="/votes/made-up-vote"');
  });
});

describe("a published article's card", () => {
  test("links to the article's page", () => {
    expect(renderToStaticMarkup(<ArticleCard article={article} />)).toContain('<a href="/articles/made-up-vote-franklin">A made-up bill fails by a hair</a>');
  });

  test("links nowhere for a draft, which has no page", () => {
    const { id: _, ...draft } = article;
    expect(renderToStaticMarkup(<ArticleCard article={draft} />)).not.toContain("<a ");
  });
});

describe("the picture a link to an article shows", () => {
  test("carries the headline whole, the summary and whose style it is in", () => {
    expect(articlePreview(article)).toEqual({ kicker: "Article · in the style of Benjamin Franklin", heading: "A made-up bill fails by a hair",
      sub: "One yea and one nay settle nothing." });
  });
});

describe("the site map", () => {
  test("lists an article's page as built", () => {
    expect(SITE_MAP).toContainEqual(["/articles/:id", "Article", "built"]);
  });
});

describe("a withdrawn article", () => {
  test("says it was withdrawn, on what day and why", () => {
    const page = renderToStaticMarkup(<WithdrawnArticleView withdrawn={{ withdrawn: "2026-09-04", reason: "It gave the wrong count." }} />);
    expect(page).toContain("<h1>This article was withdrawn</h1>");
    expect(page).toContain("Sep 4, 2026");
    expect(page).toContain("It gave the wrong count.");
  });
});
