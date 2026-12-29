// The browser tab says the page, then the site's name once: the layout adds the name, so a page never does.
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const APP = new URL("../app/", import.meta.url);

test("no page puts the site's name in its own title", () => {
  expect(readFileSync(new URL("layout.tsx", APP), "utf8")).toContain("template: `%s · ${SITE_NAME}`");
  for (const file of readdirSync(APP, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx"))) {
    expect(readFileSync(new URL(file, APP), "utf8"), file).not.toMatch(/title: [^,\n]*Shining Beacon Media/);
  }
});
