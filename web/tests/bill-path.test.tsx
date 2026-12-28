// The five steps a bill goes through, drawn to the one it has reached.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { BillPath } from "../components/BillPath.tsx";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const steps = (step: number) => renderToStaticMarkup(<BillPath step={step} />).match(/<li[^>]*>/g)!;

describe("a bill's path", () => {
  test("names the five steps in order", () => {
    const words = renderToStaticMarkup(<BillPath step={1} />).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    expect(words).toBe("01 Introduced 02 Passed one chamber 03 Passed both chambers 04 Sent to the President 05 Became law");
  });

  test("marks the steps behind the bill, the one it is at, and none ahead of it", () => {
    const at = steps(3);
    expect(at.map((li) => /class="(\w*)"/.exec(li)![1])).toEqual(["done", "done", "now", "", ""]);
    expect(at.filter((li) => li.includes('aria-current="step"'))).toEqual([at[2]]);
  });

  test("draws the steps one after another, each knowing its turn", () => {
    expect(steps(5).map((li) => /--i:(\d)/.exec(li)![1])).toEqual(["0", "1", "2", "3", "4"]);
  });

  test("moves only for a reader who has not asked for less motion, and holds its finished colours for everyone else", () => {
    const css = read("app/globals.css");
    const moving = css.indexOf("animation: path-draw");
    expect(moving).toBeGreaterThan(0);
    expect(css.lastIndexOf("@media (prefers-reduced-motion: no-preference) {", moving)).toBeGreaterThan(css.lastIndexOf("\n}\n", moving));
    expect(css).toMatch(/\n\.progress li\.done \{ border-top-color: var\(--yea\);/);
  });

  test("waits to be scrolled to, and is drawn in full on a page no script has touched", () => {
    const html = renderToStaticMarkup(<BillPath step={3} />);
    expect(html).toMatch(/^<div data-play="shown"><ol>/);
    expect(read("app/globals.css")).toMatch(/\.progress \[data-play="waiting"\] li::before \{ animation: none; transform: scaleX\(0\); \}/);
  });

  test("is on a bill's page at the bill's own step, and over the President's desk at the fourth", () => {
    expect(read("app/bills/[id]/page.tsx")).toContain("<BillPath step={bill.step} />");
    expect(read("app/white-house/page.tsx")).toContain("<BillPath step={4} />");
  });
});
