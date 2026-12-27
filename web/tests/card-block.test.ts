// Every card and list on the site is one block, the card colour at one opacity, over a photo that fills the window on every tab but Home.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const WEB = new URL("..", import.meta.url).pathname;
const read = (file: string) => readFileSync(join(WEB, file), "utf8");
const GLOBALS = read("app/globals.css");

/** @return [string[]] every stylesheet under a folder, the staff admin's left out */
function sheets(dir: string): string[] {
  return readdirSync(join(WEB, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".css") && !f.startsWith("admin"))
    .map((f) => join(dir, f));
}

/** @return [string] the declarations of the rule whose selector list is exactly `selector` */
function rule(css: string, selector: string): string {
  const at = css.split("\n").findIndex((line) => line.startsWith(`${selector} {`));
  if (at < 0) throw new Error(`no rule for ${selector}`);
  const from = css.split("\n").slice(at).join("\n");
  return from.slice(from.indexOf("{") + 1, from.indexOf("}"));
}

describe("one block for every card and list", () => {
  test("the block is the card colour at 86%, defined once", () => {
    expect(GLOBALS.match(/--block:/g)).toHaveLength(1);
    expect(GLOBALS).toMatch(/:root \{[^}]*--block: rgba\(13, 19, 34, 0\.86\);/);
  });

  test.each([
    ["app/globals.css", [".panel, .entry, .rep", ".tile", ".progress li", ".glance", ".chamber-tabs a", ".map-controls", ".map-stage", ".table-wrap"]],
    ["app/white-house/whitehouse.module.css", [".office", ".dept"]],
    ["app/courts/courts.module.css", [".justice", ".circuit", ".aside"]],
    ["app/statehouse/statehouse.module.css", [".officer", ".aside"]],
    ["app/explainers/explainers.module.css", [".card"]],
    ["app/shows/onair.module.css", [".feed", ".aside"]],
    ["components/ShowLineup.module.css", [".card"]],
    ["app/wiki/wiki.module.css", [".grid a", ".figure"]],
    ["components/WorldDeskView.module.css", [".card", ".rows", ".resolutions > li", ".more"]],
    ["app/about/about.module.css", [".source"]],
    ["app/search/tools.module.css", [".day", ".card"]],
  ])("%s draws its cards and lists in the block", (file, selectors) => {
    const css = read(file);
    for (const selector of selectors) expect(rule(css, selector), `${file} ${selector}`).toMatch(/background: var\(--block\);/);
  });

  test("no stylesheet keeps an old card colour", () => {
    for (const file of [...sheets("app"), ...sheets("components")]) {
      const css = read(file);
      expect(css, file).not.toContain("rgba(13, 19, 34, 0.72)");
      expect(css, file).not.toContain("rgba(20, 32, 74, 0.55)");
    }
  });
});

describe("the photo behind a tab", () => {
  test("fills the window wider than a phone; a phone keeps its flat shade", () => {
    const wide = GLOBALS.slice(GLOBALS.indexOf("@media (min-width: 801px) {"));
    expect(GLOBALS).toContain("@media (min-width: 801px) {");
    const block = wide.slice(0, wide.indexOf("\n}") + 2);
    expect(block).toMatch(/\.backdrop\.full img \{[^}]*width: 100%;/);
    expect(block).toMatch(/\.backdrop\.full \.fade \{[^}]*radial-gradient/);
  });
});
