// Backstage's play button: the week's strips acted out one after another, the background going to each one's studio.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { BackstagePlay, WeekPlaying } from "../components/BackstagePlay.tsx";
import { StudioBackdrop } from "../components/StudioBackdrop.tsx";
import type { Strip } from "../lib/backstage.ts";
import { STUDIOS } from "../lib/studios.ts";

const strip = (date: string, showId: string, clock: string | null = null): Strip => ({ date, showId, clock, today: "A day.", facts: [], lines: [{ who: "dot", says: "Ten." }] });
/** A week as the page has it, newest first; Monday and Wednesday are in the same studio. */
const WEEK = [strip("2026-12-30", "yea-or-nay"), strip("2026-12-29", "so-ordered", "9:59 a.m."), strip("2026-12-28", "yea-or-nay")];
const ORDER = [...WEEK].reverse();
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const words = (html: string) => html.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("the play button", () => {
  test("offers this week, or the week a reader has gone back to, and draws no studio until it is pressed", () => {
    const html = renderToStaticMarkup(<BackstagePlay strips={WEEK} thisWeek />);
    expect(html).toMatch(/<button [^>]*>Play this week<\/button>/);
    expect(html).not.toContain("/studios/");
    expect(words(renderToStaticMarkup(<BackstagePlay strips={WEEK} thisWeek={false} />))).toBe("Play the week");
  });

  test("is not there in a week without a strip", () => {
    expect(renderToStaticMarkup(<BackstagePlay strips={[]} thisWeek />)).toBe("");
  });

  test("is there only where the crew can move; the strips below are the same story to read", () => {
    const css = read("components/BackstagePlay.module.css"), moving = css.indexOf("@media (max-height: 2400px) and (prefers-reduced-motion: no-preference)");
    expect(css.slice(0, moving)).toMatch(/\.play \{ display: none; \}/);
    expect(css.slice(moving)).toMatch(/\.play \{ display: flex;/);
  });
});

describe("a week playing", () => {
  test("says whose day it is and which studio it is in, and can be stopped", () => {
    const html = renderToStaticMarkup(<WeekPlaying strips={ORDER} at={1} onStop={() => {}} />);
    expect(words(html)).toContain(`Tuesday, December 29 Studio ${STUDIOS["so-ordered"]!.num} · ${STUDIOS["so-ordered"]!.room} · 9:59 a.m.`);
    expect(html).toMatch(/<button [^>]*>Stop<\/button>/);
    expect(html).toMatch(/^<section [^>]*data-stretch/);
  });

  test("has each studio of the week behind it once, starting in the first strip's", () => {
    const html = renderToStaticMarkup(<StudioBackdrop week={ORDER} at={0} />);
    const rooms = [...html.matchAll(/data-lineup-studio="(\d)"( data-role="on")?/g)].map((m) => [m[1], m[2] !== undefined]);
    expect(rooms).toEqual([["0", true], ["1", false]]);
    expect(html.indexOf("/studios/yea-or-nay/")).toBeLessThan(html.indexOf("/studios/so-ordered/"));
    expect(html).toContain('aria-hidden="true"');
  });

  test("switches studios the way the shows' lineup does", () => {
    const pan = read("components/StudioPan.tsx");
    expect(pan.split("--stu-holo\": 0").length - 1, "one switch, which both use").toBe(1);
    expect(read("components/StudioBackdrop.tsx")).toMatch(/<StudioPan to=\{/);
  });

  test("acts a strip only in its own studio, once the switch to it is over", () => {
    const crew = read("components/StudioCrew.tsx");
    expect(crew).toContain("now.strips[now.at]!.showId === showId");
    expect(crew).toContain("TRANSITION_MS");
  });
});

test("the keyboard goes to Stop without moving the page, which would cut its scroll to the studio short", () => {
  for (const file of ["components/StudioStretch.tsx", "components/BackstagePlay.tsx"]) {
    expect(read(file), file).not.toContain("autoFocus");
    expect(read(file), file).toMatch(/<button [^>]*ref=\{takeKeyboard\}/);
  }
  expect(read("components/useStage.ts")).toMatch(/takeKeyboard[^;]*focus\(\{ preventScroll: true \}\)/);
});

test("the Backstage page has the button above its strips", () => {
  expect(read("app/backstage/page.tsx")).toMatch(/<\/header>\s*<BackstagePlay strips=\{strips\} thisWeek=\{monday === mondayOf\(today\)\} \/>\s*\{strips\.map/);
});
