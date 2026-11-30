// Portraits are linked from their sources, never copied to our servers.
import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const WEB = fileURLToPath(new URL("../", import.meta.url));

test("no page uses Next's image component, which would fetch a portrait and keep a copy on our server", () => {
  const copying = globSync("{app,components,lib}/**/*.{ts,tsx}", { cwd: WEB })
    .filter((path) => readFileSync(WEB + path, "utf8").includes("next/image"));
  expect(copying).toEqual([]);
});
