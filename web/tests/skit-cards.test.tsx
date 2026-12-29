// The skit archive: each filmed skit in the same card as an episode, on its show's page and on Backstage.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { SkitCards } from "../components/SkitCards.tsx";
import type { Strip } from "../lib/backstage.ts";

const strip = (date: string, youtubeId: string | null): Strip => ({ date, showId: "yea-or-nay", clock: null, today: "The House returns.", facts: [], lines: [{ who: "dot", says: "Ten." }], youtubeId });
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("the skits on video", () => {
  test("are each an episode's card, with its picture, its day and Like and Comment on YouTube", () => {
    const html = renderToStaticMarkup(<SkitCards strips={[strip("2026-12-28", "Tow7gPOI_us")]} />);
    expect(html.split("<article")).toHaveLength(2);
    expect(html).toContain(">Backstage · Monday, December 28<");
    expect(html).toContain('src="https://i.ytimg.com/vi/Tow7gPOI_us/hqdefault.jpg"');
    expect(html).toContain('href="https://www.youtube.com/watch?v=Tow7gPOI_us"');
    expect(html).toContain('aria-label="Like this skit on YouTube"');
    expect(html).toContain("Dec 28, 2026");
    expect(html).not.toMatch(/edition|Sources/);
  });

  test("leave out a skit with no video yet, and are not there at all when none has one", () => {
    expect(renderToStaticMarkup(<SkitCards strips={[strip("2026-12-29", null), strip("2026-12-28", "Tow7gPOI_us")]} />).split("<article")).toHaveLength(2);
    expect(renderToStaticMarkup(<SkitCards strips={[strip("2026-12-29", null)]} />)).toBe("");
  });

  test("show the newest twelve on a show's page, with the way to the rest, and every one on Backstage", () => {
    const many = Array.from({ length: 15 }, (_, i) => strip(`2027-01-${String(31 - i).padStart(2, "0")}`, `video-${String(i).padStart(5, "0")}`));
    const some = renderToStaticMarkup(<SkitCards strips={many} most={12} />);
    expect(some.split("<article")).toHaveLength(13);
    expect(some).toContain('<a href="/backstage#skits"');
    const all = renderToStaticMarkup(<SkitCards strips={many} />);
    expect(all.split("<article")).toHaveLength(16);
    expect(all).not.toContain("/backstage#skits");
  });

  test("are on both pages", () => {
    expect(read("components/ShowPageView.tsx")).toContain("<SkitCards strips={story} most={EPISODES_LISTED} />");
    expect(read("app/backstage/page.tsx")).toContain("<SkitCards strips={filmed} />");
  });
});
