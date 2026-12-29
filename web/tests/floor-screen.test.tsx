// The House floor on the Capitol live page: YouTube's own player on the House Clerk's own channel, which plays its newest session.
// YouTube's rules: https://developers.google.com/youtube/terms/required-minimum-functionality
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { FloorScreen } from "../components/FloorScreen.tsx";
import { HOUSE_CHANNEL, HOUSE_SESSIONS } from "../lib/onair.ts";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const html = renderToStaticMarkup(<FloorScreen />);
const words = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("the House floor on Capitol live", () => {
  test("says whose video it is and links to their channel", () => {
    expect(words).toContain("Office of the Clerk");
    expect(html).toContain(`href="${HOUSE_CHANNEL}"`);
  });

  test("asks YouTube for nothing until a reader presses play", () => {
    expect(html).toMatch(/<button[^>]*type="button"/);
    expect(html).not.toMatch(/iframe|ytimg|youtube\.com\/embed/);
  });

  test("plays the Clerk's list of sessions, newest first, so no day's video has to be looked up", () => {
    expect(HOUSE_SESSIONS).toBe("UULVqU8qiVHYmLsF0JIMByCTvw");
    const code = read("components/FloorScreen.tsx");
    expect(code).toContain('listType: "playlist", list: HOUSE_SESSIONS');
    expect(code).toContain("loadYouTube()");
  });

  test("tells the reader when the video does not load, with the way to it", () => {
    expect(read("components/FloorScreen.tsx")).toMatch(/failed && <p role="alert"/);
  });

  test("is never under YouTube's 200 pixels inside its border, and its button is only as wide as its words", () => {
    const css = read("components/FloorScreen.module.css");
    expect(Number(css.match(/\.screen \{[^}]*min-height: (\d+)px/)?.[1])).toBeGreaterThanOrEqual(202);
    expect(css).toMatch(/\.waiting button \{[^}]*width: auto/);
  });

  test("puts nothing in front of the player", () => {
    expect(read("components/FloorScreen.tsx")).toMatch(/if \(asked\) return <div ref=\{place\} className=\{styles\.screen\} \/>;/);
  });

  test("is on the page, before the links to the other feeds", () => {
    const page = read("app/capitol-live/page.tsx");
    expect(page.indexOf("<FloorScreen />")).toBeGreaterThan(-1);
    expect(page.indexOf("<FloorScreen />")).toBeLessThan(page.indexOf("The feeds</h2>"));
  });
});
