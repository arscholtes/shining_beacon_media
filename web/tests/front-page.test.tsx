// The front page's lead in its three shapes: an event headed by an article, an event headed by the record, and on a quiet
// day the docket. None of them is sample copy.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { TopStory } from "../components/TopStory.tsx";
import type { Chamber } from "../lib/db/home.ts";
import { statusLine } from "../lib/floor.ts";
import { quietLead, type FrontCard } from "../lib/front.ts";
import { articleLabel } from "../lib/writers.ts";

const byArticle: FrontCard = {
  key: "us-119-hr-9000", href: "/articles/us-119-2-s-600-wells", kicker: "Veto override", at: "2026-12-18T05:00:00.000Z",
  headline: "Made-up records bill becomes law as the Senate votes 98 to 1 to override", summary: "It is law without the President.",
  byline: articleLabel("wells", null),
  more: [
    { href: "/votes/us-119-2-s-600", label: "U.S. Senate roll call, 98 to 1" },
    { href: "/articles/us-119-2-h-500-wells", label: "House votes 415 to 5 to override a made-up veto" },
    { href: "/votes/us-119-2-h-500", label: "U.S. House roll call, 415 to 5" },
  ],
  fold: null,
};
const byRecord: FrontCard = {
  key: "us-119-hr-9001", href: "/votes/us-119-2-h-704", kicker: "Vote on passage", at: "2026-12-20T17:00:00.000Z",
  headline: "H.R. 9001: A made-up bill", summary: "U.S. House, On Passage: Passed, 300 to 100.", byline: null, more: [], fold: null,
};
const quiet = { headline: "The 120th Congress begins Sunday", summary: "Made-up status lines." };

describe("the lead, when an article heads the event", () => {
  const story = renderToStaticMarkup(<TopStory lead={byArticle} quiet={quiet} />);

  test("is the page's one headline, linking to the article", () => {
    expect(story).toContain('href="/articles/us-119-2-s-600-wells"');
    expect(story.match(/<h1>/g)).toHaveLength(1);
    expect(story).toContain("<h1>Made-up records bill becomes law as the Senate votes 98 to 1 to override</h1>");
  });

  test("gives its kicker, its summary, its date and the label saying an AI drafted it", () => {
    expect(story).toContain("Veto override");
    expect(story).toContain("It is law without the President.");
    expect(story).toContain("Dec 18, 2026");
    expect(story).toContain(articleLabel("wells", null));
  });

  test("links each of the event's other items under it", () => {
    for (const m of byArticle.more) expect(story).toContain(`href="${m.href}"`);
    expect(story).toContain("House votes 415 to 5 to override a made-up veto");
  });
});

describe("the lead, when the record heads the event", () => {
  const story = renderToStaticMarkup(<TopStory lead={byRecord} quiet={quiet} />);

  test("links to the roll call, in the record's words, with no writer's label", () => {
    expect(story).toContain('href="/votes/us-119-2-h-704"');
    expect(story).toContain("<h1>H.R. 9001: A made-up bill</h1>");
    expect(story).toContain("300 to 100");
    expect(story).not.toContain("AI");
  });
});

describe("the lead, when its headline is a long official title", () => {
  const title = "H.J.Res. 210: Providing for congressional disapproval under chapter 8 of title 5, United States Code, of a made-up rule";
  const story = renderToStaticMarkup(<TopStory lead={{ ...byRecord, headline: title }} quiet={quiet} />);

  test("is drawn smaller, whole, so the lead keeps to the first screen", () => {
    expect(story).toContain(`<h1 class="long">${title}</h1>`);
  });

  test("leaves a headline of a usual length at the usual size", () => {
    expect(renderToStaticMarkup(<TopStory lead={byArticle} quiet={quiet} />)).toContain("<h1>Made-up records bill");
  });
});

const bills = (ns: number[]) => ns.map((n) => ({ href: `/bills/us-119-hr-${n}`, label: `H.R. ${n}: Made-up act ${n}` }));
const signingDay: FrontCard = {
  key: "laws:2026-12-30", href: null, kicker: "Became law", at: "2026-12-30T05:00:00.000Z", headline: "6 bills became law on Dec 30",
  summary: "H.R. 31, H.R. 675, H.R. 990 and 3 more.", byline: null, more: bills([31, 675, 990, 1008]),
  fold: { label: "All 6 bills", links: bills([2210, 4382]) },
};

describe("the lead, when many bills became law on one day", () => {
  const story = renderToStaticMarkup(<TopStory lead={signingDay} quiet={quiet} />);

  test("is the page's one headline, and not a link, since no one page holds the day's laws", () => {
    expect(story).toContain("<h1>6 bills became law on Dec 30</h1>");
    expect(story).toContain('<div class="top-story-main">');
    expect(story).not.toMatch(/<a class="top-story-main"/);
  });

  test("links the first four bills and folds the rest under a plain disclosure", () => {
    for (const m of signingDay.more) expect(story).toContain(`href="${m.href}"`);
    expect(story).toMatch(/<details class="front-fold"><summary>All 6 bills<\/summary><ul class="front-more">.*href="\/bills\/us-119-hr-2210".*href="\/bills\/us-119-hr-4382".*<\/ul><\/details>/);
  });
});

describe("the lead on a quiet day", () => {
  const story = renderToStaticMarkup(<TopStory lead={null} quiet={quiet} />);

  test("is the docket, as the page's one headline, linking to the full calendar", () => {
    expect(story).toContain("<h1>The 120th Congress begins Sunday</h1>");
    expect(story).toContain("Made-up status lines.");
    expect(story).toContain('href="/calendar"');
    expect(story).toContain("The docket");
  });

  test("is not sample copy", () => {
    expect(story).not.toContain("sample-tag");
    expect(story).not.toContain("Lorem");
  });
});

const chamber = (fields: Partial<Chamber>): Chamber => ({
  body: "us-house", name: "U.S. House", inSession: false, convenedAt: "2026-12-21T10:00:00", adjournedAt: "2026-12-21T17:00:00",
  nextConveneAt: "2027-01-03T11:00:00", nextIsProForma: false, sourceId: "house-floor-day", logAt: null, logSaid: null, ...fields,
});
const house = chamber({});
const senate = chamber({ body: "us-senate", name: "U.S. Senate", nextConveneAt: "2027-01-03T11:45:00", nextIsProForma: true, sourceId: "senate-floor-log" });
const NEW_YEAR = new Date("2027-01-01T18:00:00Z");

describe("the quiet day's headline", () => {
  test("is the next Congress when it begins within the week, by the day of the week", () => {
    expect(quietLead([house, senate], { number: 120, startDate: "2027-01-03" }, "2026-12-21", NEW_YEAR).headline).toBe("The 120th Congress begins Sunday");
  });

  test("is the next return when no Congress begins within the week", () => {
    const later = chamber({ nextConveneAt: "2027-01-06T12:00:00" });
    expect(quietLead([later], { number: 121, startDate: "2029-01-03" }, "2026-12-21", NEW_YEAR).headline).toBe("The House returns Wed, Jan 6 at 12:00 PM ET");
  });

  test("gives each chamber's status in the floor page's words and the day of the last roll calls", () => {
    const { summary } = quietLead([house, senate], null, "2026-12-21", NEW_YEAR);
    expect(summary).toContain(statusLine(house, NEW_YEAR));
    expect(summary).toContain(statusLine(senate, NEW_YEAR));
    expect(summary).toContain("The last roll calls were on Dec 21.");
  });
});

describe("the lead's code", () => {
  test("sets no timer, so it moves only when a reader reloads", () => {
    expect(readFileSync("components/TopStory.tsx", "utf8")).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
  });
});
