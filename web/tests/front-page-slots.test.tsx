// The front page's slots beside and under the top story: the list of events by score, the docket from the chambers' floor
// status in full and in one line, and the Congressional Wiki's roll call on this day. All of it comes from the record; none of it is sample copy.
import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Docket, DocketLine } from "../components/Docket.tsx";
import { FrontList } from "../components/FrontList.tsx";
import { WikiFeature } from "../components/WikiFeature.tsx";
import type { Chamber } from "../lib/db/home.ts";
import type { OnThisDayRollCall } from "../lib/db/wiki.ts";
import { statusLine } from "../lib/floor.ts";
import type { FrontCard } from "../lib/front.ts";
import { articleLabel } from "../lib/writers.ts";

const card = (n: number, more = 0, byline: string | null = null): FrontCard => ({
  key: `made-up-bill-${n}`, href: `/votes/made-up-vote-${n}`, kicker: "Vote on passage", at: "2026-12-17T15:00:00.000Z",
  headline: `Made-up headline ${n}`, summary: `Made-up summary ${n}.`, byline,
  more: Array.from({ length: more }, (_, i) => ({ href: `/votes/made-up-vote-${n}-${i}`, label: `Made-up link ${n}.${i}` })),
  fold: null,
});

describe("the list under the lead", () => {
  const list = renderToStaticMarkup(<FrontList cards={[card(1, 2, articleLabel("franklin", null)), card(2), card(3)]} lines={[card(4), card(5)]} />);

  test("shows each card with its kicker, headline, summary and date, linking to what heads it", () => {
    expect(list.match(/<article class="front-card"/g)).toHaveLength(3);
    expect(list).toContain('href="/votes/made-up-vote-1"');
    expect(list).toContain("Vote on passage");
    expect(list).toContain("Made-up headline 1");
    expect(list).toContain("Made-up summary 1.");
    expect(list).toContain("Dec 17");
  });

  test("gives a card led by an article the label saying an AI drafted it", () => {
    expect(list).toContain(articleLabel("franklin", null));
  });

  test("links a card's other items under it", () => {
    expect(list).toContain('href="/votes/made-up-vote-1-0"');
    expect(list).toContain("Made-up link 1.1");
  });

  test("gives the rest as text lines: a headline and a date, with nothing linked under them", () => {
    expect(list.match(/<li class="front-line"/g)).toHaveLength(2);
    expect(list).toContain('href="/votes/made-up-vote-4"');
    expect(list).toContain("Made-up headline 4");
    expect(list).not.toContain("Made-up summary 4.");
  });

  test("is left out when the record has nothing for it", () => {
    expect(renderToStaticMarkup(<FrontList cards={[]} lines={[]} />)).toBe("");
  });

  test("sets no timer, and the carousel it replaced is gone", () => {
    expect(readFileSync("components/FrontList.tsx", "utf8")).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
    expect(existsSync("components/ArticleCarousel.tsx")).toBe(false);
    expect(readFileSync("app/page.tsx", "utf8")).not.toContain("ArticleCarousel");
  });

  test("is not sample copy", () => {
    expect(list).not.toContain("sample-tag");
    expect(list).not.toContain("Lorem");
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

describe("a signing day in the list under the lead", () => {
  const day = (n: number): FrontCard => ({
    key: `laws:2026-12-${n}`, href: null, kicker: "Became law", at: `2026-12-${n}T05:00:00.000Z`, headline: `3 bills became law on Dec ${n}`,
    summary: "H.R. 1, H.R. 2 and H.R. 3.", byline: null, more: [{ href: `/bills/us-119-hr-${n}1`, label: `H.R. ${n}1: Made-up act` }],
    fold: { label: "All 3 bills", links: [2, 3].map((i) => ({ href: `/bills/us-119-hr-${n}${i}`, label: `H.R. ${n}${i}: Made-up act` })) },
  });
  const list = renderToStaticMarkup(<FrontList cards={[day(28)]} lines={[{ ...day(22), more: [], fold: { label: "All 3 bills", links: [...day(22).more, ...day(22).fold!.links] } }]} />);

  test("gives a card its headline without a link, its first bills, and the rest folded", () => {
    expect(list).toContain("<h3>3 bills became law on Dec 28</h3>");
    expect(list).toContain('href="/bills/us-119-hr-281"');
    expect(list).toMatch(/<details class="front-fold"><summary>All 3 bills<\/summary>.*href="\/bills\/us-119-hr-283"/);
  });

  test("gives a text line its headline without a link and every bill folded under it", () => {
    expect(list).toMatch(/<li class="front-line">.*3 bills became law on Dec 22<.*<details class="front-fold"><summary>All 3 bills<\/summary>.*href="\/bills\/us-119-hr-223"/);
  });
});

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

describe("the docket in one line, for phones", () => {
  const SATURDAY = new Date("2026-12-12T17:00:00Z");
  const line = renderToStaticMarkup(<DocketLine chambers={[house, senate]} now={SATURDAY} />);

  test("says in a few words whether each chamber is in or out, and when it is back", () => {
    expect(line).toContain("House out, back Mon, Dec 14");
    expect(line).toContain("Senate in session");
  });

  test("links to the full calendar", () => {
    expect(line).toMatch(/^<a class="docket-line" href="\/calendar">/);
  });

  test("says a chamber is out with no return when none is published", () => {
    expect(renderToStaticMarkup(<DocketLine chambers={[{ ...house, nextConveneAt: null }]} now={SATURDAY} />)).toContain("House out");
  });

  test("says a chamber is due back once its return time has passed with no word that it sat", () => {
    expect(renderToStaticMarkup(<DocketLine chambers={[house]} now={new Date("2026-12-14T18:00:00Z")} />)).toContain("House due back Mon, Dec 14");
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
