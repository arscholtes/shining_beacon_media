// A skit's film: an opening card, the skit as the site plays it, and a closing card with what is real in it. Only our own
// recorder loads it, and it never shows a strip to the public before its day.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ClosingCard, SkitFilm } from "../components/broadcast/SkitFilm.tsx";
import { filmsUpTo, type Strip } from "../lib/backstage.ts";
import { isBuilt } from "../lib/routes.ts";

const strip: Strip = {
  date: "2026-12-28", showId: "yea-or-nay", clock: "10:29 a.m.", today: "The House returns.",
  facts: [{ says: "The House returns at 10:30 a.m.", from: "/floor" }, { says: "The Senate meets at 1 p.m.", from: "/floor" }], lines: [{ who: "dot", says: "In sixty—" }],
};
const words = (html: string) => html.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("a skit's film", () => {
  test("opens on the day, the studio and the time, over the studio with its cast", () => {
    const html = renderToStaticMarkup(<SkitFilm strip={strip} />);
    expect(words(html)).toContain("Backstage · Season 1: The New Congress Monday, December 28 Studio 1 · Under the dome · 10:29 a.m.");
    expect(html).toContain("/studios/yea-or-nay/");
    expect(html).toMatch(/data-stretch/);
  });

  test("closes on every fact it used, that the crew are made up, and where to read the story", () => {
    const text = words(renderToStaticMarkup(<ClosingCard strip={strip} />));
    for (const part of ["What is real in it", "The House returns at 10:30 a.m.", "The Senate meets at 1 p.m.", "The crew are made-up characters. An AI writer drafts each strip. It posts unless a person stops it.", "shiningbeaconmedia.com/backstage"]) expect(text).toContain(part);
  });

  test("closes without a heading over nothing when the skit used no fact", () => {
    expect(words(renderToStaticMarkup(<ClosingCard strip={{ ...strip, facts: [] }} />))).not.toContain("What is real in it");
  });

  test("is lettered for a phone: the speech, the names and the facts are larger than on a page", () => {
    const css = read("components/broadcast/SkitFilm.module.css");
    const size = (rule: RegExp) => Number(css.match(rule)?.[1] ?? 0);
    expect(size(/\.film \[data-bubble\] \{[^}]*font-size: ([\d.]+)vh/)).toBeGreaterThanOrEqual(2.8);
    expect(size(/\.film \[data-name\] \{[^}]*font-size: ([\d.]+)vh/)).toBeGreaterThanOrEqual(1.8);
    expect(size(/\.facts li \{[^}]*font: 600 ([\d.]+)vh/)).toBeGreaterThanOrEqual(4);
  });

  test("tells the recorder when it starts, once the studio has loaded, and when it is over", () => {
    const film = read("components/broadcast/SkitFilm.tsx");
    expect(film).toContain("window.__film?.(");
    expect(film).toContain("document.fonts.ready");
    expect(film).toMatch(/did not load/);
  });
});

describe("a skit's page for the recorder", () => {
  test("shows strips up to today, or ahead of their day only on a machine told to film ahead", () => {
    expect(filmsUpTo("2026-12-28", undefined)).toBe("2026-12-28");
    expect(filmsUpTo("2026-12-28", "")).toBe("2026-12-28");
    expect(filmsUpTo("2026-12-28", "0")).toBe("2026-12-28");
    expect(filmsUpTo("2026-12-28", "1")).toBe("9999-12-31");
  });

  test("is a page of the site map that nothing links to, and finds nothing for a day that is not a date", () => {
    expect(isBuilt("/broadcast/skit/2026-12-28")).toBe(true);
    const page = read("app/broadcast/skit/[date]/page.tsx");
    expect(page).toContain("filmsUpTo(easternToday(), process.env.SKITS_AHEAD)");
    expect(page).toMatch(/test\(date\)\) notFound\(\)/);
    expect(read("fly.toml")).not.toContain("SKITS_AHEAD");
  });
});
