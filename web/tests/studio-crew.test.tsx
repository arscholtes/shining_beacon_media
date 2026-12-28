// The studio's pan on a loop, the crew at work on its floor, each labelled with a name and a job, and becs among them.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CrewFloor } from "../components/StudioCrew.tsx";
import { CREW, pickVisit, shiftOn, type Visit } from "../lib/crew.ts";
import { FLOOR_SPOTS, RIG_SPOT, STUDIOS, SWEEP_S, WALK } from "../lib/studios.ts";

const css = readFileSync(new URL("../components/StudioBackdrop.module.css", import.meta.url), "utf8");
const IDS = Object.keys(STUDIOS);

/** @return [() => number] a repeatable stand-in for Math.random */
function seeded(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const MONDAY = "2026-12-28", THURSDAY = "2026-12-31";
const visits = (id: string, day = MONDAY, n = 60): Visit[] => Array.from({ length: n }, (_, i) => pickVisit(id, day, seeded(i + 1)));

describe("who is on the studio floor", () => {
  test("is the day's shift, whoever is asking, each standing at a different place", () => {
    for (const id of IDS) for (const v of visits(id)) {
      expect([...v.crew.map((c) => c.person.id), ...v.walkers.map((p) => p.id)].sort()).toEqual(shiftOn(id, MONDAY).map((p) => p.id).sort());
      expect(new Set(v.crew.map((c) => c.at)).size).toBe(v.crew.length);
      for (const c of v.crew.filter((c) => c.person.figure !== "desk")) expect(FLOOR_SPOTS).toContain(c.at);
    }
  });

  test("where they stand changes from visit to visit", () => {
    expect(new Set(visits("yea-or-nay").map((v) => v.crew.map((c) => c.at).join())).size).toBeGreaterThan(5);
  });

  test("becs is on the floor every visit, at a place nobody else stands", () => {
    for (const id of IDS) for (const v of visits(id)) {
      expect(FLOOR_SPOTS).toContain(v.becsAt);
      expect(v.crew.map((c) => c.at)).not.toContain(v.becsAt);
    }
  });

  test("Among Nations has its desk computer with Kenji beside it, and it stands alone on his day off; no other studio has one", () => {
    for (const v of visits("among-nations")) {
      expect(v.rig).toBe(true);
      expect(v.crew.filter((c) => c.person.figure === "desk").map((c) => c.person.id)).toEqual(["kenji"]);
      expect([...v.crew.map((c) => c.at), v.becsAt]).not.toContain(RIG_SPOT);
    }
    expect(visits("among-nations", THURSDAY)[0]!.crew.some((c) => c.person.id === "kenji")).toBe(false);
    for (const id of IDS.filter((i) => i !== "among-nations")) for (const v of visits(id)) expect(v.rig).toBe(false);
  });
});

describe("the crew drawn on the floor", () => {
  const at = (id: string, spot: number) => ({ person: CREW.find((p) => p.id === id)!, at: FLOOR_SPOTS[spot]! });
  const walt = CREW.find((p) => p.id === "walt")!;
  const visit: Visit = { crew: [at("dot", 0), at("theo", 1), at("kenji", 4)], walkers: [walt], becsAt: FLOOR_SPOTS[2]!, rig: true };
  const html = renderToStaticMarkup(<CrewFloor showId="among-nations" visit={visit} walkers={[{ id: 1, from: 0, ltr: true, person: walt }]} />);

  test("everyone on the floor has a name and a job under them, the one crossing it too", () => {
    for (const label of ["Dot - Floor Director", "Theo - Camera", "Kenji - New York Desk", "Walt - Cable"]) expect(html.split(`>${label}<`).length - 1, label).toBe(1);
    expect(html).not.toMatch(/>DIRECTOR<|>HOST</);
  });

  test("each is drawn in their own colours, the director too", () => {
    for (const { person } of visit.crew) expect(html, person.id).toContain(person.look.shirt);
  });

  test("becs is never drawn without her label, Becs - Host", () => {
    expect(html).toContain('role="img" aria-label="Becs, the host"');
    const lamps = html.split('class="ca ').length - 1;
    expect(lamps).toBe(1);
    expect(html.split(">Becs - Host<").length - 1).toBe(lamps);
    expect(html).not.toMatch(/anthropic|co-anchor|co-host/i);
  });

  test("becs is the lamp, never a face", () => {
    expect(html).toContain("ca-bezel");
    expect(html).not.toMatch(/becs[^>]*<svg/);
  });

  test("the director stands in the studio's light", () => {
    expect(html).toContain(STUDIOS["among-nations"]!.accent);
  });

  test("the desk computer shows a document being read, and no game", () => {
    expect(html).toContain('data-figure="rig"');
    expect(html).toContain('data-screen="document"');
    const styles = readFileSync(fileURLToPath(new URL("../components/StudioBackdrop.module.css", import.meta.url)), "utf8");
    for (const move of ["aim", "push", "flash"]) expect(styles).not.toContain(`@keyframes ${move} `);
  });

  test("nothing is drawn before the visit is picked", () => {
    const empty = renderToStaticMarkup(<CrewFloor showId="yea-or-nay" visit={null} walkers={[]} />);
    expect(empty).not.toContain("<svg");
    expect(empty).not.toContain("Host");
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
    expect(css).toMatch(new RegExp(`animation: [\\w-]*walk calc\\(${WALK.seconds}s / var\\(--people, 1\\)\\) linear forwards`));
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
