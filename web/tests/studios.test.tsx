import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ShowPageView } from "../components/ShowPageView.tsx";
import { StudioBackdrop } from "../components/StudioBackdrop.tsx";
import { StudioDirectory } from "../components/StudioDirectory.tsx";
import type { Show } from "../lib/db/record.ts";
import { SHOW_PAGES } from "../lib/shows.ts";
import { cameraAt, DIRECTORY_DRAWING, FLOORS, headerShade, LAYERS, layerHref, markHref, panProgress, shotCameras, STUDIOS } from "../lib/studios.ts";

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));
const IDS = Object.keys(SHOW_PAGES);
const LINEUP: Show[] = IDS.map((id) => ({ id, name: `Show ${id}`, covers: `What ${id} covers`, published: id === "yea-or-nay" }));
const count = (html: string, s: string) => html.split(s).length - 1;

/** @return [string[]] every file under `dir`, as paths from it */
const filesUnder = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name).slice(dir.length));

describe("the seven studios", () => {
  test("every show has its studio, numbered and named as the directory board names them", () => {
    expect(Object.keys(STUDIOS).sort()).toEqual([...IDS].sort());
    expect(Object.fromEntries(IDS.map((id) => [id, [STUDIOS[id]!.num, STUDIOS[id]!.room]]))).toEqual({
      "yea-or-nay": [1, "Under the dome"], "the-whip-count": [2, "The tally room"], "faithfully-executed": [3, "West wing"],
      "so-ordered": [4, "The old court chamber"], "the-several-states": [5, "The long gallery"], "among-nations": [6, "The treaty room"],
      "in-congress-assembled": [7, "The library in the crypt"],
    });
  });

  test("the directory lists the floors from the dome down, with every studio once", () => {
    expect(FLOORS.map((f) => f.name)).toEqual(["Under the dome", "Main floor", "Ground floor"]);
    expect(FLOORS.flatMap((f) => f.shows)).toEqual(["yea-or-nay", "the-whip-count", "the-several-states", "among-nations", "faithfully-executed", "so-ordered", "in-congress-assembled"]);
  });

  test("each studio's five layers are drawings on our own server, at the widths the pan expects", () => {
    for (const id of IDS) {
      LAYERS.forEach((layer, i) => {
        const path = join(PUBLIC, layerHref(id, i));
        expect(existsSync(path), path).toBe(true);
        expect(readFileSync(path, "utf8")).toMatch(new RegExp(`^<svg [^>]*viewBox="0 0 ${layer.width} 900"`));
      });
    }
  });

  test("every studio drawing is safe to show as an image: no script, nothing fetched from elsewhere", () => {
    const files = filesUnder(join(PUBLIC, "studios"));
    expect(files.length).toBe(IDS.length * LAYERS.length + IDS.length + 1);
    for (const file of files) {
      const svg = readFileSync(join(PUBLIC, "studios", file), "utf8");
      expect(svg, file).not.toMatch(/<script|<foreignObject|@import|\son[a-z]+=/i);
      expect(svg.replaceAll("http://www.w3.org/", ""), file).not.toMatch(/https?:\/\//);
    }
  });

  test("the camera stands where the board's camera does, and the eight still shots run the whole pan", () => {
    expect(cameraAt(0)).toEqual([0, 0, 0, 0, 0]);
    expect(cameraAt(3200)).toEqual([-960, -3200, -3584, -3904, -4960]);
    expect(shotCameras()).toHaveLength(8);
    expect(shotCameras()[0]).toBe(0);
    expect(shotCameras()[7]).toBe(3200);
  });

  test("how far down the page the reader is, from 0 to 1, is where the camera stands", () => {
    expect(panProgress(0, 2000, 800)).toBe(0);
    expect(panProgress(600, 2000, 800)).toBe(0.5);
    expect(panProgress(1200, 2000, 800)).toBe(1);
    expect(panProgress(5000, 2000, 800)).toBe(1);
    expect(panProgress(-40, 2000, 800)).toBe(0);
    expect(panProgress(10, 830, 800)).toBe(0);
  });
});

describe("the shade under the site's header", () => {
  test("covers the header wherever it is: all of it at the top of the page, what is left of it in the window after a scroll", () => {
    expect(headerShade(470, 0)).toEqual({ inView: 470, onPage: 470 });
    expect(headerShade(170, 300)).toEqual({ inView: 170, onPage: 470 });
    expect(headerShade(-130.4, 600)).toEqual({ inView: 0, onPage: 470 });
  });

  test("is as deep as the header measures, still or moving, not a fixed height that a phone's taller header outgrows", () => {
    const css = readFileSync(new URL("../components/StudioBackdrop.module.css", import.meta.url), "utf8");
    const veils = css.match(/\.veil\s*\{[^}]*\}/g) ?? [];
    expect(veils.length).toBe(2);
    expect(veils.some((v) => v.includes("var(--stu-head-page"))).toBe(true);
    expect(veils.some((v) => v.includes("var(--stu-head-view"))).toBe(true);
    for (const v of veils) expect(v, v).not.toMatch(/0\.94\)\s+\d+px/);
  });
});

describe("a studio behind the page", () => {
  const html = renderToStaticMarkup(<StudioBackdrop showId="so-ordered" />);

  test("is hidden from screen readers", () => {
    expect(html).toMatch(/^<div[^>]*aria-hidden="true"/);
  });

  test("pans five layers and keeps eight still shots for readers who turn motion off", () => {
    LAYERS.forEach((_, i) => expect(count(html, `"${layerHref("so-ordered", i)}"`)).toBe(1 + 8));
    expect(count(html, 'preserveAspectRatio="xMidYMid slice"')).toBe(8);
    expect(html).toContain(`x="${cameraAt(3200)[4]}"`);
  });

  test("leaves out the After Hours lighting, which waits for a schedule", () => {
    expect(html).not.toContain("l5.svg");
  });

  test("refuses a show that has no studio", () => {
    expect(() => renderToStaticMarkup(<StudioBackdrop showId="no-such-show" />)).toThrow(/studio/);
  });
});

describe("the studio directory", () => {
  const html = renderToStaticMarkup(<StudioDirectory current="so-ordered" lineup={LINEUP} />);

  test("leads to every show's page, each named by its studio", () => {
    expect(html).toContain('aria-label="The seven studios"');
    for (const s of LINEUP) {
      expect(html).toContain(`href="/shows/${s.id}"`);
      expect(html).toContain(`aria-label="Studio ${STUDIOS[s.id]!.num}, ${STUDIOS[s.id]!.room}: ${s.name}"`);
    }
  });

  test("marks the show the reader is on, and only that one", () => {
    expect(count(html, 'aria-current="page"')).toBe(1);
    expect(html).toMatch(/<a [^>]*href="\/shows\/so-ordered"[^>]*aria-current="page"/);
    expect(count(html, "You are here")).toBe(1);
  });

  test("goes floor by floor from the dome down", () => {
    const at = FLOORS.map((f) => html.indexOf(`>${f.name}<`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  test("says which of the other shows are still in development", () => {
    expect(count(html, "In development · coming soon")).toBe(5);
  });

  test("draws the lighthouse and each show's mark from our own files", () => {
    expect(html).toContain(`src="${DIRECTORY_DRAWING}"`);
    expect(existsSync(join(PUBLIC, DIRECTORY_DRAWING))).toBe(true);
    for (const id of IDS) {
      expect(html).toContain(`src="${markHref(id)}"`);
      expect(existsSync(join(PUBLIC, markHref(id)))).toBe(true);
    }
  });
});

describe("a show page", () => {
  const show = LINEUP.find((s) => s.id === "yea-or-nay")!;
  const html = renderToStaticMarkup(<ShowPageView show={show} lineup={LINEUP} rundown={[]} episodes={[]} signature={{ kind: "link" }} />);

  test("stands in its own studio", () => {
    expect(html).toContain(`"${layerHref("yea-or-nay", 1)}"`);
    expect(html).not.toContain(layerHref("so-ordered", 1));
  });

  test("lists the rest of the lineup as the studio directory", () => {
    expect(html).toContain('aria-label="The seven studios"');
    expect(html).toMatch(/<a [^>]*href="\/shows\/yea-or-nay"[^>]*aria-current="page"/);
  });
});
