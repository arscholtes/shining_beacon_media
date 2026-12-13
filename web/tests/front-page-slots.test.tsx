// The front page's slots under the top story: the carousel of published articles, the docket from the chambers' floor
// status, and the Congressional Wiki's roll call on this day. All of it comes from the record; none of it is sample copy.
import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ArticleCarousel } from "../components/ArticleCarousel.tsx";
import { Docket } from "../components/Docket.tsx";
import { WikiFeature } from "../components/WikiFeature.tsx";
import type { ArticleEntry } from "../lib/db/article.ts";
import type { Chamber } from "../lib/db/home.ts";
import type { OnThisDayRollCall } from "../lib/db/wiki.ts";
import { statusLine } from "../lib/floor.ts";
import { articleLabel } from "../lib/writers.ts";

const article = (n: number, published: string): ArticleEntry => ({
  id: `made-up-vote-${n}-franklin`, writer: "franklin", headline: `Made-up headline ${n}`,
  summary: `Made-up summary ${n}.`, editor: null, published,
});
const three = [article(2, "2026-09-02"), article(3, "2026-09-01"), article(4, "2026-08-31")];

describe("the carousel of published articles", () => {
  const row = renderToStaticMarkup(<ArticleCarousel articles={three} />);

  test("shows each article as a card linking to its page, with its headline, summary, date and the AI label", () => {
    expect(row.match(/<article class="entry"/g)).toHaveLength(3);
    expect(row).toContain('href="/articles/made-up-vote-2-franklin"');
    expect(row).toContain("Made-up headline 2");
    expect(row).toContain("Made-up summary 2.");
    expect(row).toContain("Sep 2, 2026");
    expect(row).toContain(articleLabel("franklin", null));
  });

  test("has no arrows while three cards fit", () => {
    expect(row).not.toContain("<button");
  });

  test("pages through more than three with a newer and an older arrow", () => {
    const more = renderToStaticMarkup(<ArticleCarousel articles={[...three, article(5, "2026-08-30")]} />);
    expect(more.match(/<button/g)).toHaveLength(2);
    expect(more).toContain('aria-label="Newer articles"');
    expect(more).toContain('aria-label="Older articles"');
  });

  test("is left out when no article follows the top story", () => {
    expect(renderToStaticMarkup(<ArticleCarousel articles={[]} />)).toBe("");
  });

  test("sets no timer, so it moves only when a reader moves it", () => {
    expect(readFileSync("components/ArticleCarousel.tsx", "utf8")).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
  });

  test("is not sample copy", () => {
    expect(row).not.toContain("sample-tag");
    expect(row).not.toContain("Lorem");
  });
});

const house: Chamber = {
  body: "us-house", name: "U.S. House", inSession: false, convenedAt: "2026-12-10T10:00:00", adjournedAt: "2026-12-10T15:00:00",
  nextConveneAt: "2026-12-14T12:00:00", nextIsProForma: true, logAt: null, logSaid: null, sourceId: "house-floor-day",
};
const senate: Chamber = {
  body: "us-senate", name: "U.S. Senate", inSession: true, convenedAt: "2026-12-11T10:00:00", adjournedAt: null,
  nextConveneAt: null, nextIsProForma: null, logAt: null, logSaid: null, sourceId: "senate-floor-log",
};

describe("the docket", () => {
  const docket = renderToStaticMarkup(<Docket chambers={[house, senate]} next={{ number: 120, startDate: "2027-01-03" }} />);

  test("gives each chamber's floor status in the floor page's own words, under the day it is about", () => {
    expect(docket).toContain(statusLine(house));
    expect(docket).toContain(statusLine(senate));
    expect(docket).toContain('<span class="mono">Dec</span><span class="day">14</span>');
    expect(docket).toContain('<span class="mono">Dec</span><span class="day">11</span>');
    expect(docket.match(/href="\/floor"/g)).toHaveLength(2);
  });

  test("says when a sitting is pro forma", () => {
    expect(docket).toContain("(pro forma)");
  });

  test("gives the day the next Congress begins, linking to its wiki page", () => {
    expect(docket).toContain("The 120th Congress begins.");
    expect(docket).toContain('<span class="mono">Jan</span><span class="day">3</span>');
    expect(docket).toContain('href="/wiki/congress-120"');
  });

  test("leaves the Congress out when the record has no next one", () => {
    expect(renderToStaticMarkup(<Docket chambers={[house]} next={null} />)).not.toContain("Congress begins");
  });

  test("keeps its link to the full calendar and is not sample copy", () => {
    expect(docket).toContain('href="/calendar"');
    expect(docket).not.toContain("sample-tag");
  });
});

const lastYear: OnThisDayRollCall = {
  id: "us-119-1-h-332", chamber: "U.S. House", congress: 119, date: "2025-12-11", question: "On Passage", result: "Passed",
  yea: 231, nay: 195, bill: "H.R. 2550", billTitle: "A made-up workforce act", sourceId: "clerk-house-votes",
};
const longAgo: OnThisDayRollCall = {
  id: "us-2-s-v45", chamber: "U.S. Senate", congress: 2, date: "1792-12-11", question: "TO AMEND THE BILL", result: null,
  yea: 5, nay: 19, bill: null, billTitle: null, sourceId: "voteview",
};

describe("the Congressional Wiki's roll call on this day", () => {
  const panel = renderToStaticMarkup(<WikiFeature vote={lastYear} />);

  test("gives the day, the chamber, the bill, the question and result in the source's words, and the count", () => {
    expect(panel).toContain("On this day");
    expect(panel).toContain("Dec 11, 2025");
    expect(panel).toContain("U.S. House");
    expect(panel).toContain("H.R. 2550, A made-up workforce act");
    expect(panel).toContain("On Passage: Passed");
    expect(panel).toContain("Yea 231");
    expect(panel).toContain("Nay 195");
  });

  test("links to the wiki page of the Congress that took it", () => {
    expect(panel).toContain('href="/wiki/congress-119"');
  });

  test("gives an old motion as the source wrote it, with no bill when the record links none", () => {
    const old = renderToStaticMarkup(<WikiFeature vote={longAgo} />);
    expect(old).toContain("TO AMEND THE BILL");
    expect(old).toContain("Dec 11, 1792");
    expect(old).not.toContain("H.R.");
    expect(old).toContain('href="/wiki/congress-2"');
  });

  test("is left out when no earlier roll call fell on this day", () => {
    expect(renderToStaticMarkup(<WikiFeature vote={null} />)).toBe("");
  });

  test("is not sample copy", () => {
    expect(panel).not.toContain("sample-tag");
    expect(panel).not.toContain("Lorem");
  });
});

describe("the front page", () => {
  test("reads no sample copy, and the sample file it read is gone", () => {
    expect(existsSync("lib/sample.ts")).toBe(false);
    expect(readFileSync("app/page.tsx", "utf8")).not.toMatch(/SampleTag|lib\/sample\.ts/);
  });
});
