// The /shows lineup: one show to a screen, with the studios switching behind the panels at a point.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ShowLineup } from "../components/ShowLineup.tsx";
import { StudioBackdrop } from "../components/StudioBackdrop.tsx";
import type { Show } from "../lib/db/record.ts";
import { SHOW_PAGES } from "../lib/shows.ts";
import { LAYERS, layerHref, showAt, STUDIOS, TRANSITION_MS } from "../lib/studios.ts";

const ORDER = ["so-ordered", "yea-or-nay", "the-whip-count", "faithfully-executed", "the-several-states", "among-nations", "in-congress-assembled"];
const LINEUP: Show[] = ORDER.map((id) => ({ id, name: `Show ${id}`, covers: `What ${id} covers`, published: id === "yea-or-nay" }));
const count = (html: string, s: string) => html.split(s).length - 1;
const escaped = (s: string) => renderToStaticMarkup(<>{s}</>);

describe("which show the window is on", () => {
  const tops = [400, 1100, 1800];

  test("switches exactly where the window's middle crosses into the next panel", () => {
    expect(showAt(1099, tops)).toBe(0);
    expect(showAt(1100, tops)).toBe(1);
    expect(showAt(1799.5, tops)).toBe(1);
    expect(showAt(1800, tops)).toBe(2);
  });

  test("switches back at the same point on the way up", () => {
    const down = [1098, 1099, 1100, 1101].map((m) => showAt(m, tops));
    const up = [1101, 1100, 1099, 1098].map((m) => showAt(m, tops));
    expect(down).toEqual([0, 0, 1, 1]);
    expect(up).toEqual([1, 1, 0, 0]);
  });

  test("holds the first show above the panels and the last below them", () => {
    expect(showAt(0, tops)).toBe(0);
    expect(showAt(99999, tops)).toBe(2);
  });

  test("the switch plays in just under a second", () => {
    expect(TRANSITION_MS).toBe(950);
  });
});

describe("the lineup's panels", () => {
  const html = renderToStaticMarkup(<ShowLineup lineup={LINEUP} />);

  test("one panel per show, in the lineup's order", () => {
    expect(count(html, "data-lineup-panel")).toBe(ORDER.length);
    const at = ORDER.map((id) => html.indexOf(`href="/shows/${id}"`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  test("each panel has the show's kicker, wordmark, tagline, studio and a link to its page", () => {
    for (const id of ORDER) {
      const copy = SHOW_PAGES[id]!;
      expect(html).toContain(escaped(copy.kicker));
      expect(html).toContain(escaped(copy.tagline));
      for (const part of copy.wordmark) expect(html).toContain(`>${escaped(part.text)}</span>`);
      expect(html).toContain(escaped(`Studio ${STUDIOS[id]!.num} · ${STUDIOS[id]!.room}`));
    }
    expect(count(html, "Open the show")).toBe(ORDER.length);
  });

  test("says which shows are still in development", () => {
    expect(count(html, "In development · coming soon")).toBe(ORDER.length - 1);
  });

  test("with motion off, each panel carries its own still studio", () => {
    for (const id of ORDER) {
      const panel = html.slice(html.indexOf(`data-lineup-panel="${id}"`));
      const end = panel.indexOf("data-lineup-panel=", 20);
      const own = end > 0 ? panel.slice(0, end) : panel;
      for (let i = 0; i < LAYERS.length; i++) expect(own, `${id} layer ${i}`).toContain(`"${layerHref(id, i)}"`);
    }
  });

});

describe("the studios behind the lineup", () => {
  const html = renderToStaticMarkup(<StudioBackdrop lineup={ORDER} />);

  test("holds every show's studio, in the lineup's order, with no still shots", () => {
    expect(html).toContain("data-lineup-stage");
    const at = ORDER.map((id) => html.indexOf(`"${layerHref(id, 1)}"`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const id of ORDER) expect(count(html, `"${layerHref(id, 0)}"`)).toBe(1);
  });

  test("each studio carries a counter with the show's place in the lineup and its room, in its colour", () => {
    ORDER.forEach((id, i) => {
      const room = html.slice(html.indexOf(`data-lineup-studio="${i}"`), html.indexOf(`data-lineup-studio="${i + 1}"`) >>> 0);
      expect(room).toContain(escaped(`${String(i + 1).padStart(2, "0")} / 07 · ${STUDIOS[id]!.room}`));
      expect(room).toContain(STUDIOS[id]!.accent);
    });
  });

  test("shows the first studio before anything switches, and draws no crew", () => {
    expect(html).toMatch(new RegExp(`data-lineup-studio="0" data-role="on"`));
    expect(count(html, 'data-role="on"')).toBe(1);
    expect(html).not.toContain("data-figure");
  });

  test("the hologram's scan bar and lines sit over the studios, and the stage stays out of motion-off pages", () => {
    const css = readFileSync(new URL("../components/StudioBackdrop.module.css", import.meta.url), "utf8");
    const motion = css.indexOf("@media (max-height: 2400px) and (prefers-reduced-motion: no-preference)");
    expect(css.indexOf(".lineup {")).toBeGreaterThan(-1);
    expect(css.indexOf(".lineup {")).toBeLessThan(motion);
    expect(css).toMatch(/\.lineup \{[^}]*display: none/);
    expect(css).toContain("@property --stu-holo");
  });
});
