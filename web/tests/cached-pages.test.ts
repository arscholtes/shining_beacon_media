// Record pages are rendered once every ten minutes and served from the server's memory in between, the same to every reader.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, test } from "vitest";
import config from "../next.config.ts";

const WEB = new URL("..", import.meta.url).pathname;
const RECORD_PAGES = [
  "app/votes/[id]/page.tsx", "app/bills/[id]/page.tsx", "app/committees/[id]/page.tsx", "app/articles/[id]/page.tsx",
  "app/topics/[id]/page.tsx", "app/courts/justices/[id]/page.tsx",
];
const IMPORT = /(?:from|import)\s+"(\.[^"]+)"/g;

/** @return [string[]] the file and every file of ours it imports, followed through their imports */
function imported(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return [];
  seen.add(file);
  for (const [, spec] of readFileSync(file, "utf8").matchAll(IMPORT)) {
    const target = resolve(dirname(file), spec!);
    if (/\.(tsx?)$/.test(target) && existsSync(target)) imported(target, seen);
  }
  return [...seen];
}

describe("a record page", () => {
  test.each(RECORD_PAGES)("%s is rendered once every ten minutes", (page) => {
    const source = readFileSync(resolve(WEB, page), "utf8");
    expect(source).toContain('export const dynamic = "force-static";');
    expect(source).toContain("export const revalidate = 600;");
  });

  test.each(RECORD_PAGES)("%s reads nothing about the reader: no cookie, no header, no query string", (page) => {
    for (const file of imported(resolve(WEB, page))) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toContain('from "next/headers"');
      expect(source, file).not.toContain("searchParams");
    }
  });
});

describe("the production build", () => {
  test("renders no page itself: every cached page waits for its first visit, since the image is built with no database", () => {
    const pages = readdirSync(resolve(WEB, "app"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx"));
    for (const page of pages) {
      const source = readFileSync(resolve(WEB, "app", page), "utf8");
      if (source.includes('export const dynamic = "force-static";')) expect(page, page).toMatch(/\[[^\]]+\]/);
    }
  });
});

describe("the page cache", () => {
  test("stays in memory, up to 128 MB, and a shared cache may serve an old copy for a day while a fresh one renders", () => {
    expect(config.experimental?.isrFlushToDisk).toBe(false);
    expect(config.cacheMaxMemorySize).toBe(128 * 1024 * 1024);
    expect(config.expireTime).toBe(86_400);
  });
});
