// The studio's pan on a loop, the crew at work on its floor, and becs, always labelled as an AI.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CrewFloor } from "../components/StudioCrew.tsx";
import { COANCHOR } from "../lib/lighthouse.ts";
import { CREW_KINDS, FLOOR_SPOTS, pickVisit, RIG_SPOT, STUDIOS, SWEEP_S, WALK, type Visit } from "../lib/studios.ts";

const css = readFileSync(new URL("../components/StudioBackdrop.module.css", import.meta.url), "utf8");
const IDS = Object.keys(STUDIOS);

/** @return [() => number] a repeatable stand-in for Math.random */
function seeded(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const visits = (id: string, n = 300): Visit[] => Array.from({ length: n }, (_, i) => pickVisit(id, seeded(i + 1)));

describe("who is on the studio floor", () => {
  test("two to four of the crew, each a different job, each at a different place on the floor", () => {
    for (const v of visits("yea-or-nay")) {
      expect(v.crew.length).toBeGreaterThanOrEqual(2);
      expect(v.crew.length).toBeLessThanOrEqual(4);
      expect(new Set(v.crew.map((c) => c.kind)).size).toBe(v.crew.length);
      expect(new Set(v.crew.map((c) => c.at)).size).toBe(v.crew.length);
      for (const c of v.crew) expect(FLOOR_SPOTS).toContain(c.at);
    }
  });

  test("every job turns up, and the director is on about half the visits, never twice", () => {
    const all = visits("so-ordered");
    for (const kind of [...CREW_KINDS, "director"]) expect(all.some((v) => v.crew.some((c) => c.kind === kind)), kind).toBe(true);
    for (const v of all) expect(v.crew.filter((c) => c.kind === "director").length).toBeLessThanOrEqual(1);
    const share = all.filter((v) => v.crew.some((c) => c.kind === "director")).length / all.length;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
  });

  test("becs is on the floor every visit, at a place nobody else stands", () => {
    for (const id of IDS) for (const v of visits(id, 60)) {
      expect(FLOOR_SPOTS).toContain(v.becsAt);
      expect(v.crew.map((c) => c.at)).not.toContain(v.becsAt);
    }
  });

  test("Among Nations has its desk computer, and nobody stands in front of it; no other studio has one", () => {
    for (const v of visits("among-nations", 60)) {
      expect(v.rig).toBe(true);
      expect([...v.crew.map((c) => c.at), v.becsAt]).not.toContain(RIG_SPOT);
    }
    for (const id of IDS.filter((i) => i !== "among-nations")) for (const v of visits(id, 20)) expect(v.rig).toBe(false);
  });

  test("each person's skin, hair and clothes are drawn from the studio's mix", () => {
    const looks = new Set(visits("the-whip-count").flatMap((v) => v.crew.map((c) => JSON.stringify(c.look))));
    expect(looks.size).toBeGreaterThan(20);
  });
});

describe("the crew drawn on the floor", () => {
  const visit: Visit = {
    crew: [{ kind: "director", at: FLOOR_SPOTS[0]!, look: { skin: "#C68A5E", hair: "#2B1D14", shirt: "#3F6FB5", pants: "#1F2840" } },
      { kind: "camera", at: FLOOR_SPOTS[1]!, look: { skin: "#F2D3B3", hair: "#A0662E", shirt: "#4E7F6E", pants: "#2B2F3A" } }],
    becsAt: FLOOR_SPOTS[2]!, rig: true,
  };
  const html = renderToStaticMarkup(<CrewFloor showId="among-nations" visit={visit} walkers={[]} />);

  test("becs is never drawn without the label saying she is an AI", () => {
    expect(html).toContain(COANCHOR.line);
    expect(html).toMatch(/role="img" aria-label="[^"]*AI[^"]*"/);
    const lamps = html.split('class="ca ').length - 1;
    const labels = html.split(COANCHOR.line).length - 1;
    expect(lamps).toBe(1);
    expect(labels).toBe(lamps);
  });

  test("becs is the lamp, never a face", () => {
    expect(html).toContain("ca-bezel");
    expect(html).not.toMatch(/becs[^>]*<svg/);
  });

  test("the director stands out in the studio's colour, with a tag naming the job", () => {
    expect(html).toContain(">DIRECTOR<");
    expect(html).toContain(STUDIOS["among-nations"]!.accent);
  });

  test("the desk computer runs a hero shooter with no game's name or marks", () => {
    expect(html).toContain('data-figure="rig"');
    expect(html).not.toMatch(/overwatch|blizzard/i);
  });

  test("nothing is drawn before the visit is picked", () => {
    const empty = renderToStaticMarkup(<CrewFloor showId="yea-or-nay" visit={null} walkers={[]} />);
    expect(empty).not.toContain("<svg");
    expect(empty).not.toContain(COANCHOR.line);
  });
});

describe("the walk", () => {
  test("a step sweeps the planted foot about as far as the body moves in it, so the feet do not slide", () => {
    const travelPerHalfStep = (WALK.travel / WALK.seconds) * (WALK.cycle / 2);
    const legShare = (WALK.leg / WALK.drawing) * WALK.height;
    const footSweep = 2 * legShare * Math.sin((WALK.swing * Math.PI) / 180);
    expect(Math.abs(footSweep - travelPerHalfStep) / travelPerHalfStep).toBeLessThan(0.05);
  });

  test("the styles walk at the pace the step is worked out for", () => {
    expect(css).toMatch(new RegExp(`animation: [\\w-]*walk ${WALK.seconds}s linear forwards`));
    expect(css).toContain(`animation-duration: ${WALK.cycle}s`);
    expect(css).toContain(`rotate(-${WALK.swing}deg)`);
    expect(css).toContain(`rotate(${WALK.swing}deg)`);
  });

  test("the knee bends as the leg swings forward", () => {
    const shin = css.match(/@keyframes shin \{.*\}/)?.[0] ?? "";
    expect(shin).not.toBe("");
    expect(shin).toMatch(/rotate\((4\d|5\d)deg\)/);
  });
});

describe("the pan on a loop", () => {
  test("sweeps end to end in a minute, back and forth, forever", () => {
    expect(SWEEP_S).toBe(60);
    expect(css).toMatch(new RegExp(`animation: [\\w-]*pan\\d ${SWEEP_S}s ease-in-out infinite alternate`));
  });

  test("moves the layers themselves, which the browser can run off the page's own work, not a value set on each scroll", () => {
    expect(css).not.toContain("--stu-p");
    for (const f of ["0.3", "1.12", "1.22", "1.55"]) expect(css).toMatch(new RegExp(`translate3d\\(calc\\(\\(100vw - 533\\.34vh\\) \\* ${f.replace(".", "\\.")}\\)`));
  });

  test("a phone loops too, rather than holding the camera still", () => {
    expect(css).not.toMatch(/0\.44 \*/);
  });

  test("every animation is inside the rule for readers who have not turned motion off", () => {
    const motion = css.indexOf("@media (max-height: 2400px) and (prefers-reduced-motion: no-preference)");
    expect(motion).toBeGreaterThan(-1);
    const end = css.indexOf("\n}\n", motion);
    const animations = [...css.matchAll(/animation(-name)?:/g)].map((m) => m.index!);
    expect(animations.length).toBeGreaterThan(5);
    for (const at of animations) {
      expect(at > motion && at < end, css.slice(at, at + 60)).toBe(true);
    }
  });
});
