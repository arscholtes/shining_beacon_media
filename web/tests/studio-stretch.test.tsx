// The clear view of the studio on a show's page: one window with nothing over it, who is in today, and a camera that goes to them.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { StudioStretch } from "../components/StudioStretch.tsx";
import type { Strip } from "../lib/backstage.ts";
import { cameraTime, floorX } from "../lib/camera.ts";
import { peopleIn } from "../lib/crew.ts";

const DAY = "2026-12-28";
const strip: Strip = { date: DAY, showId: "yea-or-nay", clock: null, today: "A day.", facts: [], lines: [{ who: "dot", says: "Ten." }, { who: "kenji", says: "Hi." }, { who: "walt", does: "Walt crosses." }] };
const words = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("the camera", () => {
  test.each([[1440, 900], [1920, 1080], [390, 844]])("puts a place on the floor in the middle of a %d by %d window", (w, h) => {
    for (const at of [1500, 2740, 3600, 4300]) expect(Math.abs(floorX(cameraTime(at, w, h, 0), at, w, h) - w / 2), String(at)).toBeLessThan(2);
  });

  test("goes the short way, on the sweep out or the sweep back", () => {
    const out = cameraTime(3600, 1440, 900, 0), back = cameraTime(3600, 1440, 900, 119_000);
    expect(back).not.toBe(out);
    expect(Math.abs(back - 119_000)).toBeLessThanOrEqual(60_000);
    expect(Math.abs(floorX(back, 3600, 1440, 900) - 720)).toBeLessThan(2);
    expect(cameraTime(3600, 1440, 900, 1_200_000 + out)).toBeCloseTo(1_200_000 + out, -1);
  });

  test("stops at the end of the room for a place too near its wall", () => {
    expect(cameraTime(0, 1440, 900, 1000)).toBe(0);
    expect(cameraTime(5856, 1440, 900, 59_000)).toBe(60_000);
  });
});

describe("who is in", () => {
  test("is the studio's own people for the day, or the strip's cast with them, and becs last", () => {
    expect(peopleIn("yea-or-nay", DAY, null)).toEqual(["Dot", "Nadia", "Becs"]);
    expect(peopleIn("yea-or-nay", DAY, strip)).toEqual(["Dot", "Kenji", "Nadia", "Walt", "Becs"]);
    expect(peopleIn("in-congress-assembled", DAY, strip)).not.toContain("Walt");
  });
});

describe("the clear view on the page", () => {
  test("says in words who is in, and links the strip only in its own studio", () => {
    const here = renderToStaticMarkup(<StudioStretch showId="yea-or-nay" today={DAY} strip={strip} />);
    expect(words(here)).toBe("In Studio 1 today: Dot, Kenji, Nadia, Walt and Becs Read today’s strip");
    expect(here).toContain('<a href="/backstage">Read today’s strip</a>');
    expect(words(renderToStaticMarkup(<StudioStretch showId="yea-or-nay" today={DAY} strip={null} />))).toBe("In Studio 1 today: Dot, Nadia and Becs");
    expect(renderToStaticMarkup(<StudioStretch showId="the-whip-count" today={DAY} strip={strip} />)).not.toContain("/backstage");
  });

  test("is one window tall while the studio moves and half that when it is still, and is not one of the page's cards", () => {
    const css = read("components/StudioStretch.module.css");
    expect(css).toMatch(/\.stretch \{[^}]*min-height: 50svh;/);
    expect(css).toMatch(/@media \(max-height: 2400px\) and \(prefers-reduced-motion: no-preference\) \{\s*\.stretch \{ min-height: 100svh; \}/);
    expect(renderToStaticMarkup(<StudioStretch showId="yea-or-nay" today={DAY} strip={null} />)).toMatch(/^<div [^>]*data-stretch/);
  });

  test("comes straight after the show's title card", () => {
    expect(read("components/ShowPageView.tsx")).toMatch(/<\/header>\s*<StudioStretch showId=\{show\.id\} today=\{today\} strip=\{strip\} \/>/);
  });

  test("is where the strip plays: it starts when a reader reaches it and stops when they leave", () => {
    const crew = read("components/StudioCrew.tsx");
    expect(crew).toContain('document.querySelector("[data-stretch]")');
    expect(crew).toContain("IntersectionObserver");
  });
});
