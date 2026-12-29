// The Backstage page: a day's strip drawn as panels in its studio, its words real text, and the cast.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { BackstageCast, StripView } from "../components/BackstageStrip.tsx";
import { panels, type Strip } from "../lib/backstage.ts";
import { backdropFor } from "../lib/backdrops.ts";
import { CREW } from "../lib/crew.ts";
import { isBuilt } from "../lib/routes.ts";

const strip: Strip = {
  date: "2026-11-02", showId: "yea-or-nay", clock: "9:59 a.m.", today: "The House meets at 10 a.m.",
  facts: [{ says: "The House meets at 10 a.m.", from: "/floor" }, { says: "Terms end at noon.", from: "https://constitution.congress.gov/x" }],
  lines: [
    { who: "dot", says: "In ten, nine, eight—" }, { who: "mags", says: "They can hear you." }, { who: "dot", says: "Good." },
    { who: "walt", does: "Walt crosses with a cable." }, { who: "kenji", says: "Is this on?" }, { who: "becs", says: "It is." },
  ],
};
const html = renderToStaticMarkup(<StripView strip={strip} />);
const words = html.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("a strip's panels", () => {
  test("keep every line, in order, with at most two people and three lines to a panel", () => {
    const made = panels(strip.lines);
    expect(made.flat()).toEqual(strip.lines);
    for (const p of made) {
      expect(new Set(p.map((l) => l.who)).size).toBeLessThanOrEqual(2);
      expect(p.length).toBeLessThanOrEqual(3);
    }
    expect(made.map((p) => p.length)).toEqual([3, 2, 1]);
  });

  test("give long lines more room", () => {
    const long = { who: "mags", says: "word ".repeat(28).trim() };
    expect(panels([long, long]).map((p) => p.length)).toEqual([1, 1]);
  });
});

describe("a strip on the page", () => {
  test("says the day, the studio and what today is, and gives every line as text beside its speaker's name", () => {
    expect(words).toContain("Monday, November 2");
    expect(words).toContain("Studio 1 · Under the dome · 9:59 a.m.");
    expect(words).toContain("The House meets at 10 a.m.");
    for (const said of ["Dot In ten, nine, eight—", "Mags They can hear you.", "Kenji Is this on?", "Becs It is."]) expect(words).toContain(said);
  });

  test("links each fact it takes to where it is from", () => {
    expect(html).toContain('<a href="/floor">The House meets at 10 a.m.</a>');
    expect(html).toContain('<a href="https://constitution.congress.gov/x" rel="noreferrer">Terms end at noon. ↗</a>');
  });

  test("sets a stage direction apart from speech", () => {
    expect(html).toMatch(/<p class="[^"]*action[^"]*">Walt crosses with a cable\.<\/p>/);
  });

  test("draws the people talking, each labelled, and hides the drawings from a screen reader", () => {
    expect(html).toContain("Dot - Floor Director");
    expect(html).toContain("Becs - Host");
    for (const drawing of html.match(/<div class="[^"]*scene[^"]*"[^>]*>/g)!) expect(drawing).toContain('aria-hidden="true"');
  });

  test("shows Kenji on a screen anywhere but New York, where he stands in the room", () => {
    expect(html).toContain('data-on-call="kenji"');
    const newYork = renderToStaticMarkup(<StripView strip={{ ...strip, showId: "among-nations" }} />);
    expect(newYork).not.toContain("data-on-call");
    expect(newYork).toContain('data-desk="kenji"');
  });
});

describe("the cast", () => {
  const cast = renderToStaticMarkup(<BackstageCast />);
  test("is everyone on the roster and becs, by full name and job", () => {
    for (const p of CREW) expect(cast).toContain(p.full);
    expect(cast).toContain("Kenji Moreau");
    expect(cast).toContain("Becs");
    expect(cast.match(/<li/g)).toHaveLength(CREW.length + 1);
  });

  test("tells the story's ten apart in a line each", () => {
    expect(CREW.filter((p) => p.about)).toHaveLength(10);
  });
});

describe("the page", () => {
  const page = readFileSync(new URL("../app/backstage/page.tsx", import.meta.url), "utf8");
  test("says once what the crew are, who writes the strips, and what becs is", () => {
    expect(page.match(/The crew are made-up characters\. An AI writer drafts each strip\. It posts unless a person stops it\. Becs is our AI host\./g)).toHaveLength(1);
  });

  test("says the tools are still being worked on, in the owner's words", () => {
    expect(page).toContain("We are continuing to develop our tools and make any adjustments to ensure the accuracy as well as the entertainment value of each video and the whole system.");
  });

  test("is built, sits under Shows, and is linked from the Shows menu and page", () => {
    expect(isBuilt("/backstage")).toBe(true);
    expect(backdropFor("/backstage").tab).toBe("/shows");
    for (const file of ["../components/Header.tsx", "../app/shows/page.tsx"]) expect(readFileSync(new URL(file, import.meta.url), "utf8"), file).toContain('<a href="/backstage">Backstage</a>');
  });
});
