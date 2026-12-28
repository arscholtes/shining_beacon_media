// The Explainers' two diagrams: how a bill becomes law, and what it takes to override a veto.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { StepDiagram } from "../components/StepDiagram.tsx";
import { DIAGRAMS, twoThirds } from "../lib/explainers.ts";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const [bill, override] = DIAGRAMS;
const drawn = (d: (typeof DIAGRAMS)[number]) => renderToStaticMarkup(<StepDiagram diagram={d} />);

describe("two-thirds of a chamber", () => {
  test("is never less than two of every three", () => {
    expect(twoThirds(435)).toBe(290);
    expect(twoThirds(100)).toBe(67);
    expect(twoThirds(3)).toBe(2);
  });
});

describe("a step diagram", () => {
  test.each(DIAGRAMS.map((d) => [d.title, d] as const))("%s lists every step in words, beside a drawing a screen reader skips", (_, d) => {
    const html = drawn(d);
    for (const s of d.steps) { expect(html).toContain(s.title); expect(html).toContain(s.text); }
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html.match(/<li[ >]/g)).toHaveLength(d.steps.length);
  });

  test("is drawn finished until a script plays it, and can be played, stepped back and stepped on", () => {
    const html = drawn(bill!);
    expect(html).toContain(`data-step="${bill!.steps.length}"`);
    expect(html).toMatch(/<li[^>]*aria-current="step"[^>]*>(?:(?!<li).)*Three ways it can end/);
    for (const name of ["Play", "Back", "Next"]) expect(html).toMatch(new RegExp(`<button type="button"[^>]*>${name}</button>`));
  });

  test("the veto one draws a seat for every member, two-thirds of them filled, with no party's colour", () => {
    const html = drawn(override!);
    expect(html.match(/<circle/g)).toHaveLength(535);
    expect(html.match(/data-chamber="house" data-yea="true"/g)).toHaveLength(290);
    expect(html.match(/data-chamber="senate" data-yea="true"/g)).toHaveLength(67);
    expect(html).toContain("290 of 435");
    expect(html).toContain("67 of 100");
    expect(read("components/StepDiagram.module.css")).not.toMatch(/ring|--dem|--rep/);
  });

  test("does not move for a reader who has asked for less motion", () => {
    expect(read("components/StepDiagram.module.css")).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*transition/);
    expect(read("components/StepDiagram.module.css").split("@media (prefers-reduced-motion: no-preference)")[0]).not.toContain("transition");
  });
});

describe("on the Explainers page", () => {
  test("they carry no SAMPLE tag, since an editor has read them, and link to the words they rest on", () => {
    const page = read("app/explainers/page.tsx");
    const section = page.slice(page.indexOf('aria-labelledby="see-h"'), page.indexOf('aria-labelledby="topics-h"'));
    expect(section).not.toMatch(/SampleTag|[Dd]raft/);
    expect(read("lib/sample/explainers.ts")).not.toContain("DIAGRAMS");
    expect(page.match(/<SampleTag \/>/g)).toHaveLength(3);
    expect(section).toContain("https://www.archives.gov/founding-docs/constitution-transcript");
    expect(section).toContain("DIAGRAMS.map");
  });
});
