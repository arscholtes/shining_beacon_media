// The studios drawn at the scale of a cathedral: Yea or Nay under the dome, and Among Nations in New York.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { StudioBackdrop } from "../components/StudioBackdrop.tsx";
import { pickVisit } from "../lib/crew.ts";
import type { Strip } from "../lib/backstage.ts";
import { LAYERS, layerHref, STUDIOS, WALK } from "../lib/studios.ts";
import { drawRoom, ROOMS } from "../scripts/draw-studios.ts";

const GREAT = ["yea-or-nay", "among-nations"];
const file = (show: string, layer: number) => readFileSync(new URL(`../public${layerHref(show, layer)}`, import.meta.url), "utf8");
const css = readFileSync(new URL("../components/StudioBackdrop.module.css", import.meta.url), "utf8");

describe("a great room's drawings", () => {
  test("are the ones the script draws, so a room can be redrawn", () => {
    expect(Object.keys(ROOMS)).toEqual(GREAT);
    for (const show of GREAT) drawRoom(show).forEach((svg, i) => expect(file(show, i), `${show} layer ${i}`).toBe(svg));
  });

  test("keep the pan's sizes, and are light enough to load behind a page", () => {
    for (const show of GREAT) {
      LAYERS.forEach((l, i) => expect(file(show, i)).toMatch(new RegExp(`^<svg [^>]*viewBox="0 0 ${l.width} 900"`)));
      expect(LAYERS.reduce((n, _, i) => n + file(show, i).length, 0), show).toBeLessThan(260_000);
    }
  });

  test("carry no name or motto that is not ours: New York is nobody's emblem, and Washington's walls are plain", () => {
    for (const show of GREAT) for (let i = 0; i < 5; i++) {
      const words = [...file(show, i).matchAll(/<text[^>]*>(.*?)<\/text>/gs)].map((m) => m[1]!.replace(/<[^>]+>/g, "")).join(" ");
      expect(words, `${show} layer ${i}`).not.toMatch(/united nations|\bUN\b|pluribus/i);
    }
  });
});

describe("the people in a great room", () => {
  test("are about an eighth of the window, where in the other rooms they are about a quarter", () => {
    const share = (show: string) => WALK.height * (STUDIOS[show]!.people ?? 1) * (190 / WALK.drawing);
    for (const show of GREAT) { expect(share(show)).toBeGreaterThan(11); expect(share(show)).toBeLessThan(14); }
    expect(share("the-whip-count")).toBeGreaterThan(23);
  });

  test("are sized by the room, all of them and becs", () => {
    expect(renderToStaticMarkup(<StudioBackdrop showId="yea-or-nay" />)).toContain(`--people:${STUDIOS["yea-or-nay"]!.people}`);
    expect(css).toContain("height: calc(40.9% * var(--people, 1))");
    expect(css).toContain("height: calc(34% * var(--people, 1))");
  });

  test("still walk without sliding: half the size, half the speed", () => {
    expect(css).toContain(`animation: walk calc(${WALK.seconds}s / var(--people, 1)) linear forwards`);
  });

  test("stand closer when they talk, since they take less room", () => {
    const strip: Strip = { date: "2026-12-28", showId: "yea-or-nay", clock: null, today: "A day.", facts: [], lines: ["dot", "mags", "theo"].map((who) => ({ who, says: "Yes." })) };
    const at = pickVisit("yea-or-nay", "2026-12-28", () => 0.4, strip).crew.filter((c) => ["dot", "mags", "theo"].includes(c.person.id)).map((c) => c.at);
    expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(220);
    expect(at[1]! - at[0]!).toBeLessThanOrEqual(260);
  });
});
