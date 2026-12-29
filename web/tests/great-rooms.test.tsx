// The seven studios, drawn at the scale of a cathedral.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { StudioBackdrop } from "../components/StudioBackdrop.tsx";
import { pickVisit } from "../lib/crew.ts";
import type { Strip } from "../lib/backstage.ts";
import { LAYERS, layerHref, PEOPLE, STUDIOS, WALK } from "../lib/studios.ts";
import { drawRoom, ROOMS } from "../scripts/draw-studios.ts";

const GREAT = Object.keys(STUDIOS);
const file = (show: string, layer: number) => readFileSync(new URL(`../public${layerHref(show, layer)}`, import.meta.url), "utf8");
const css = readFileSync(new URL("../components/StudioBackdrop.module.css", import.meta.url), "utf8");

describe("a great room's drawings", () => {
  test("are the ones the script draws, so a room can be redrawn", () => {
    expect(Object.keys(ROOMS).sort()).toEqual([...GREAT].sort());
    for (const show of GREAT) drawRoom(show).forEach((svg, i) => expect(file(show, i), `${show} layer ${i}`).toBe(svg));
  });

  test("keep the pan's sizes, and are light enough to load behind a page", () => {
    for (const show of GREAT) {
      LAYERS.forEach((l, i) => expect(file(show, i)).toMatch(new RegExp(`^<svg [^>]*viewBox="0 0 ${l.width} 900"`)));
      expect(LAYERS.reduce((n, _, i) => n + file(show, i).length, 0), show).toBeLessThan(260_000);
    }
  });

  test("carry no name or motto that is not ours: no emblem in New York, and no motto or seal in Washington", () => {
    for (const show of GREAT) for (let i = 0; i < 5; i++) {
      const words = [...file(show, i).matchAll(/<text[^>]*>(.*?)<\/text>/gs)].map((m) => m[1]!.replace(/<[^>]+>/g, "")).join(" ");
      expect(words, `${show} layer ${i}`).not.toMatch(/united nations|\bUN\b|pluribus|seal of|equal justice/i);
    }
  });
});

describe("what each room is known by", () => {
  const words = (show: string) => [0, 1, 2, 3, 4].flatMap((i) => [...file(show, i).matchAll(/<text[^>]*>(.*?)<\/text>/gs)].map((m) => m[1]!.replace(/<[^>]+>/g, "")));

  test("the long gallery has a bay for each of the fifty states, the District and the five territories, all one size", () => {
    const codes = words("the-several-states").filter((w) => /^[A-Z]{2}$/.test(w));
    expect(new Set(codes).size).toBe(56);
    for (const code of ["DC", "PR", "GU", "VI", "AS", "MP", "IN"]) expect(codes).toContain(code);
    expect(file("the-several-states", 1).match(/href="#bay"/g)).toHaveLength(56);
  });

  test("the tally room gives the House's majority, the court's bench has nine chairs, and the crypt has its door with the sign that is always on", () => {
    expect(words("the-whip-count")).toEqual(expect.arrayContaining(["218", "TO PASS"]));
    expect(file("so-ordered", 2).match(/href="#chair"/g)).toHaveLength(9);
    expect(words("in-congress-assembled")).toContain("ON AIR");
  });
});

describe("the people in a great room", () => {
  test("are about an eighth of the window, the same in every room", () => {
    const share = WALK.height * PEOPLE * (190 / WALK.drawing);
    expect(share).toBeGreaterThan(11);
    expect(share).toBeLessThan(14);
  });

  test("are sized by one setting, all of them and becs", () => {
    for (const show of GREAT) expect(renderToStaticMarkup(<StudioBackdrop showId={show} />), show).toContain(`--people:${PEOPLE}`);
    expect(css).toContain("height: calc(40.9% * var(--people))");
    expect(css).toContain("height: calc(34% * var(--people))");
  });

  test("still walk without sliding: half the size, half the speed", () => {
    expect(css).toContain(`animation: walk calc(${WALK.seconds}s / var(--people)) linear forwards`);
  });

  test("stand closer when they talk, since they take less room", () => {
    const strip: Strip = { date: "2026-12-28", showId: "yea-or-nay", clock: null, today: "A day.", facts: [], lines: ["dot", "mags", "theo"].map((who) => ({ who, says: "Yes." })) };
    const at = pickVisit("yea-or-nay", "2026-12-28", () => 0.4, strip).crew.filter((c) => ["dot", "mags", "theo"].includes(c.person.id)).map((c) => c.at);
    expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(220);
    expect(at[1]! - at[0]!).toBeLessThanOrEqual(260);
  });
});
