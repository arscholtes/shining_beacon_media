// The Floor's latest vote: the seats take their colours in a sweep across the room, which must never pass for a replay.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { SeatMap, type MapSeat } from "../components/SeatMap.tsx";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const seat = (id: string, left: number, key: string, answer: string | null): MapSeat =>
  ({ personId: id, name: id, party: null, place: null, initials: null, state: null, stateName: null, key, answer, left, top: 10 });
const seats = [seat("a", 80, "yea", "Yea"), seat("b", 10, "nay", "Nay"), seat("c", 45, "none", null)];
const map = (detail: "party" | "answer") => renderToStaticMarkup(
  <SeatMap title="U.S. House" seats={seats} size={2} legendTitle="Answer" legend={[{ key: "yea", label: "Yea", count: 1 }]} idle={{ kicker: "", big: "Passed", small: "" }} view="map" detail={detail} />);

describe("the latest vote on the seat map", () => {
  test("fills by where a seat is, left to right, whatever its member answered", () => {
    const html = map("answer");
    expect(html).toContain('class="hemicycle fills"');
    expect([...html.matchAll(/class="seat k-(\w+)" style="[^"]*--x:([\d.]+)/g)].map((m) => [m[1], m[2]])).toEqual([["yea", "0.8"], ["nay", "0.1"], ["none", "0.45"]]);
  });

  test("waits to be scrolled to, and gives the result and every count at once", () => {
    const html = map("answer");
    expect(html).toContain('data-play="shown"');
    expect(html).toContain("Passed");
    expect(html).toMatch(/Yea<\/span><span class="mono">1</);
  });

  test("the other ways of colouring the seats do not move", () => {
    expect(map("party")).not.toContain("fills");
    expect(map("party")).not.toContain("--x");
  });

  test("moves only for a reader who has not asked for less motion", () => {
    const css = read("app/globals.css");
    const moving = css.indexOf("animation: seat-fill");
    expect(moving).toBeGreaterThan(0);
    expect(css.lastIndexOf("@media (prefers-reduced-motion: no-preference) {", moving)).toBeGreaterThan(css.lastIndexOf("\n}\n", moving));
    expect(css).toMatch(/\[data-play="waiting"\] \.fills \.seat \{ animation: none; background: #2e3756; \}/);
  });

  test("the page says the sweep is not the order members voted in, wherever it is seen", () => {
    expect(read("app/floor/page.tsx")).toContain('<span className="fill-note"> The colours come in from left to right, not in the order members voted.</span>');
    expect(read("app/globals.css")).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.fill-note \{ display: none; \} \}/);
  });
});
