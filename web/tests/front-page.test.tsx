// The front page's top story: the newest published article, under the label saying an AI drafted it, or a plain line
// saying none is published yet. Neither is sample copy.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { TopStory } from "../components/TopStory.tsx";
import * as sample from "../lib/sample.ts";
import { articleLabel } from "../lib/writers.ts";

const article = {
  id: "made-up-vote-franklin", writer: "franklin" as const, headline: "A made-up bill fails by a hair",
  summary: "One yea and one nay settle nothing.", editor: null, published: "2026-09-02",
};

describe("the top story, once an article is published", () => {
  const story = renderToStaticMarkup(<TopStory article={article} />);

  test("leads with the article's headline and links to its page", () => {
    expect(story).toMatch(/^<a class="top-story" href="\/articles\/made-up-vote-franklin">/);
    expect(story).toContain("<h1>A made-up bill fails by a hair</h1>");
  });

  test("gives its summary, the day it was published and the label saying an AI drafted it", () => {
    expect(story).toContain("One yea and one nay settle nothing.");
    expect(story).toContain("Sep 2, 2026");
    expect(story).toContain(articleLabel("franklin", null));
  });

  test("names the editor when one changed the text", () => {
    expect(renderToStaticMarkup(<TopStory article={{ ...article, editor: "A. Made-up Editor" }} />)).toContain("Edited by A. Made-up Editor.");
  });

  test("is not marked as sample copy", () => {
    expect(story).not.toContain("sample-tag");
  });
});

describe("the top story, before any article is published", () => {
  const story = renderToStaticMarkup(<TopStory article={null} />);

  test("says so plainly, still as the page's one headline", () => {
    expect(story).toContain("<h1>No article is published yet</h1>");
  });

  test("links to no article and carries no filler or sample tag", () => {
    expect(story).not.toContain("/articles/");
    expect(story).not.toContain("Lorem ipsum");
    expect(story).not.toContain("sample-tag");
  });
});

describe("the sample copy", () => {
  test("no longer holds a made-up top story", () => {
    expect(sample).not.toHaveProperty("TOP_STORY");
  });
});
