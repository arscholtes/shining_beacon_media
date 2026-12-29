// Watching in the studio: the latest episode plays on the studio's screen, a button plays the skit, and only one of them has
// the stage at a time. YouTube's rules: https://developers.google.com/youtube/terms/required-minimum-functionality
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { StudioStretch } from "../components/StudioStretch.tsx";
import type { Strip } from "../lib/backstage.ts";
import { peopleIn } from "../lib/crew.ts";
import type { Episode } from "../lib/db/onair.ts";
import { afterPlayer, nextStrip, NOTHING, skitsOf, stage, type Stage, whileSeen } from "../lib/stage.ts";

const DAY = "2026-12-30";
const strip = (date: string, showId = "yea-or-nay"): Strip => ({ date, showId, clock: null, today: "A day.", facts: [], lines: [{ who: "dot", says: "Ten." }] });
const EPISODE: Episode = { id: "ep-2", title: "The newer episode", dek: "What it covers", segment: null, published: "2026-12-18", url: null, youtubeId: "abc123XYZ_-", edition: "senate", sources: 3 };
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const stretch = (over: Partial<Parameters<typeof StudioStretch>[0]> = {}) => renderToStaticMarkup(
  <StudioStretch showId="yea-or-nay" showName="Yea or Nay" today={DAY} strip={null} episode={EPISODE} skits={[]} {...over} />);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const PLAYING = 1, PAUSED = 2, ENDED = 0, UNSTARTED = -1, BUFFERING = 3, CUED = 5;

describe("the stage", () => {
  const skit: Stage = { on: "skit", strips: [strip("2026-12-28"), strip("2026-12-30")], at: 0 };
  afterEach(() => stage.set(NOTHING));

  test("goes live when the episode plays, and stands down when it is paused or over", () => {
    const live = afterPlayer(NOTHING, PLAYING);
    expect(live).toEqual({ on: "episode" });
    expect(afterPlayer(live, PAUSED)).toEqual(NOTHING);
    expect(afterPlayer(live, ENDED)).toEqual(NOTHING);
  });

  test("stays as it was while the video loads or stalls", () => {
    for (const state of [UNSTARTED, BUFFERING, CUED]) {
      expect(afterPlayer(NOTHING, state)).toEqual(NOTHING);
      expect(afterPlayer({ on: "episode" }, state)).toEqual({ on: "episode" });
    }
  });

  test("keeps the skit that paused the video, and gives it up when the video plays again", () => {
    expect(afterPlayer(skit, PAUSED)).toBe(skit);
    expect(afterPlayer(skit, PLAYING)).toEqual({ on: "episode" });
  });

  test("plays a week's strips one after another, then is empty", () => {
    const second = nextStrip(skit);
    expect(second).toEqual({ ...skit, at: 1 });
    expect(nextStrip(second as typeof skit)).toEqual(NOTHING);
  });

  test("tells everyone listening when it changes, and only then", () => {
    const heard = vi.fn(), stop = stage.subscribe(heard);
    stage.set(NOTHING);
    expect(heard).not.toHaveBeenCalled();
    stage.set(skit);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(stage.get()).toBe(skit);
    stop();
    stage.set(NOTHING);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("a skit and whether its studio is in the window", () => {
  const watched = () => { const arrive = vi.fn(), leave = vi.fn(); return { arrive, leave, seen: whileSeen(arrive, leave) }; };

  test("waits for a studio the page is still scrolling to, rather than taking it for one the reader has left", () => {
    const { arrive, leave, seen } = watched();
    seen(false);
    expect(leave).not.toHaveBeenCalled();
    expect(arrive).not.toHaveBeenCalled();
    seen(true);
    expect(arrive).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();
  });

  test("starts at once where the studio is already in the window, and stops when the reader leaves it", () => {
    const { arrive, leave, seen } = watched();
    seen(true);
    expect(arrive).toHaveBeenCalledTimes(1);
    seen(false);
    expect(leave).toHaveBeenCalledTimes(1);
  });

  test("is what the crew follow", () => {
    expect(read("components/StudioCrew.tsx")).toMatch(/whileSeen\(/);
  });
});

describe("a show's skit buttons", () => {
  const labels = (week: Strip[]) => skitsOf("yea-or-nay", DAY, week).map((s) => [s.label, s.strips.map((x) => x.date)]);

  test("are today's skit, and the week's in order when there are more", () => {
    expect(labels([strip(DAY), strip("2026-12-28")])).toEqual([["Today’s skit", [DAY]], ["Play the week", ["2026-12-28", DAY]]]);
    expect(labels([strip(DAY)])).toEqual([["Today’s skit", [DAY]]]);
  });

  test("offer the week's earlier skits on a day without one", () => {
    expect(labels([strip("2026-12-29"), strip("2026-12-28")])).toEqual([["Play the week", ["2026-12-28", "2026-12-29"]]]);
    expect(labels([strip("2026-12-28")])).toEqual([["This week’s skit", ["2026-12-28"]]]);
  });

  test("are only this show's, and there are none without a skit", () => {
    expect(labels([strip(DAY, "so-ordered")])).toEqual([]);
    expect(labels([])).toEqual([]);
  });
});

describe("the studio's screen", () => {
  test("is our picture of the episode until someone presses play, with nothing of YouTube's player loaded", () => {
    const html = stretch();
    expect(html).toMatch(/<button [^>]*aria-label="Play The newer episode"/);
    expect(html).toContain('src="https://i.ytimg.com/vi/abc123XYZ_-/hqdefault.jpg"');
    expect(html).not.toMatch(/<iframe|<script|youtube\.com\/embed|iframe_api/);
  });

  test("has the episode's title as its heading, with its edition, date, sources and YouTube beside it", () => {
    const html = stretch();
    expect(html).toMatch(/<section [^>]*id="latest"[^>]*aria-labelledby="latest-h"/);
    expect(html).toMatch(/<h2 [^>]*id="latest-h"[^>]*>The newer episode<\/h2>/);
    for (const part of ["What it covers", "Senate edition", "Dec 18, 2026", "Sources: 3 documents", `On set today: ${peopleIn("yea-or-nay", DAY, null)[0]}`]) expect(words(html)).toContain(part);
    expect(html).toContain('href="https://www.youtube.com/watch?v=abc123XYZ_-"');
    expect(html).not.toContain("Latest episode");
  });

  test("shows the studio's own sign on a show with no episode yet, with nothing to press", () => {
    const html = stretch({ episode: null });
    expect(html).toContain("No episode of Yea or Nay is published yet.");
    expect(html).not.toMatch(/<button|ytimg/);
  });

  test("links an episode that is not on YouTube to where it is", () => {
    const html = stretch({ episode: { ...EPISODE, youtubeId: null, url: "https://example.org/ep-2" } });
    expect(html).toContain('href="https://example.org/ep-2"');
    expect(html).not.toMatch(/<button|ytimg/);
  });

  test("offers the skits it is given, and always today's strip to read", () => {
    const today = strip(DAY), html = stretch({ strip: today, skits: skitsOf("yea-or-nay", DAY, [today]) });
    expect(html).toMatch(/<button [^>]*>Today’s skit<\/button>/);
    expect(html).toContain('<a href="/backstage">Read today’s strip</a>');
    expect(stretch()).not.toContain("skit");
  });

  test("is never smaller than YouTube allows, fits above the crew, and gives the room to a skit", () => {
    const css = read("components/StudioStretch.module.css");
    expect(css).toMatch(/\.screen \{[^}]*min-height: 200px;/);
    expect(css).toMatch(/\.screen \{[^}]*aspect-ratio: 16 \/ 9;/);
    expect(css).toMatch(/\[data-stage="skit"\] \.screen[^{]*\{[^}]*visibility: hidden;/);
  });

  test("shows the skit buttons only where the crew can move", () => {
    const css = read("components/StudioStretch.module.css"), moving = css.indexOf("@media (max-height: 2400px) and (prefers-reduced-motion: no-preference)");
    expect(css.slice(0, moving)).toMatch(/\.skits \{ display: none; \}/);
    expect(css.slice(moving)).toMatch(/\.skits \{ display: flex;/);
  });
});

test("the studio rests while the video covers the whole screen", () => {
  expect(read("components/StudioBackdrop.module.css")).toMatch(/:global\(html:has\(iframe:fullscreen\)\) \.studio \* \{ animation-play-state: paused !important; \}/);
});

describe("YouTube's player", () => {
  const page = () => {
    const scripts: { src: string; onerror?: () => void; remove: () => void }[] = [];
    const fake = { YT: undefined as unknown, onYouTubeIframeAPIReady: undefined as undefined | (() => void) };
    vi.stubGlobal("window", fake);
    vi.stubGlobal("document", { createElement: () => ({ src: "", remove: () => {} }), head: { append: (s: (typeof scripts)[number]) => scripts.push(s) } });
    return { scripts, fake };
  };
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  test("is fetched from YouTube once, however often it is asked for", async () => {
    const { scripts, fake } = page(), { loadYouTube } = await import("../lib/youtube.ts");
    const first = loadYouTube(), second = loadYouTube();
    expect(scripts.map((s) => s.src)).toEqual(["https://www.youtube.com/iframe_api"]);
    fake.YT = { Player: class {} };
    fake.onYouTubeIframeAPIReady!();
    expect(await first).toBe(fake.YT);
    expect(await second).toBe(fake.YT);
  });

  test("says so when it cannot be fetched, and is asked for again the next time", async () => {
    const { scripts } = page(), { loadYouTube } = await import("../lib/youtube.ts");
    const first = loadYouTube();
    scripts[0]!.onerror!();
    await expect(first).rejects.toThrow("YouTube's player did not load");
    void loadYouTube();
    expect(scripts).toHaveLength(2);
  });
});

test("a show's page puts the latest episode on the screen and hands it the week's skits", () => {
  expect(read("components/ShowPageView.tsx")).toMatch(/<\/header>\s*<StudioStretch showId=\{show\.id\} showName=\{show\.name\} today=\{today\} strip=\{strip\} episode=\{latest \?\? null\} skits=\{skitsOf\(show\.id, today, week\)\} \/>/);
  expect(read("app/shows/[id]/page.tsx")).toContain("week={strips}");
});
