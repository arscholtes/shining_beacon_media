// The story in a show's studio: what has happened so far, what is real in it, and every strip's dialogue, to read.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { StudioStory } from "../components/StudioStory.tsx";
import type { Strip } from "../lib/backstage.ts";

const strip = (date: string, over: Partial<Strip> = {}): Strip => ({
  date, showId: "yea-or-nay", clock: "10:29 a.m.", today: "The House returns.",
  facts: [{ says: `The House returns on ${date}.`, from: "/floor" }, { says: "Terms end at noon.", from: "https://constitution.congress.gov/x" }],
  lines: [{ who: "dot", says: "In sixty, fifty-nine—" }, { who: "walt", does: "Walt crosses with a cable." }, { who: "becs", says: `Noted, ${date}.` }], ...over,
});
const STRIPS = [strip("2026-12-28"), strip("2026-12-21", { clock: null }), strip("2026-12-14")];
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const html = renderToStaticMarkup(<StudioStory strips={STRIPS} soFar="Dot has counted down for six days." />);

describe("the story in a studio", () => {
  test("opens with the story so far, then the newest strip's facts, each linked to where it is from", () => {
    expect(html).toMatch(/<section [^>]*id="story"/);
    expect(words(html)).toContain("So far Dot has counted down for six days.");
    expect(words(html)).toContain("What’s real in it");
    expect(html).toContain('<a href="/floor">The House returns on 2026-12-28.</a>');
    expect(html).toContain('<a href="https://constitution.congress.gov/x" rel="noreferrer">Terms end at noon. ↗</a>');
  });

  test("gives every line of every strip as text, newest strip first, with who says it", () => {
    const text = words(html);
    for (const day of ["Monday, December 28 · 10:29 a.m.", "Monday, December 21", "Monday, December 14 · 10:29 a.m."]) expect(text).toContain(day);
    expect(text.indexOf("Noted, 2026-12-28.")).toBeLessThan(text.indexOf("Noted, 2026-12-21."));
    expect(text.indexOf("Noted, 2026-12-21.")).toBeLessThan(text.indexOf("Noted, 2026-12-14."));
    expect(html).toMatch(/<dt[^>]*>Dot<\/dt><dd[^>]*>In sixty, fifty-nine—<\/dd>/);
    expect(html).toMatch(/<dt[^>]*>Becs<\/dt>/);
  });

  test("sets a stage direction apart, under nobody's name", () => {
    expect(html).toMatch(/<dt[^>]*><\/dt><dd class="[^"]*action[^"]*">Walt crosses with a cable\.<\/dd>/);
  });

  test("shows the newest strip open and folds the earlier ones, each with its own facts", () => {
    const folded = html.split("<details").slice(1);
    expect(folded).toHaveLength(2);
    expect(folded[0]).toContain("The House returns on 2026-12-21.");
    expect(html.slice(0, html.indexOf("<details"))).toContain("Noted, 2026-12-28.");
  });

  test("says the crew are made up, an AI drafts it and it posts unless a person stops it", () => {
    expect(words(html)).toContain("The crew are made-up characters. An AI writer drafts each strip. It posts unless a person stops it.");
  });

  test("leaves out the story so far until someone has written it, and the whole section before a first strip", () => {
    expect(words(renderToStaticMarkup(<StudioStory strips={STRIPS} soFar={null} />))).not.toContain("So far");
    expect(renderToStaticMarkup(<StudioStory strips={[]} soFar={null} />)).toBe("");
  });

  test("can play each strip, where the crew can move", () => {
    expect(html.match(/<button [^>]*>Play it<\/button>/g)).toHaveLength(3);
    const css = read("components/StudioStory.module.css"), moving = css.indexOf("@media (max-height: 2400px) and (prefers-reduced-motion: no-preference)");
    expect(css.slice(0, moving)).toMatch(/\.play \{ display: none; \}/);
  });
});

test("a show's page has its story, and a link to it in the section menu only when there is one", () => {
  const page = read("components/ShowPageView.tsx");
  expect(page).toContain("<StudioStory strips={story} soFar={soFar} />");
  expect(page).toMatch(/story\.length > 0 && <a href="#story">/);
  expect(read("app/shows/[id]/page.tsx")).toMatch(/stripsIn\(show\.id, today\), soFar\(show\.id, today\)/);
});
