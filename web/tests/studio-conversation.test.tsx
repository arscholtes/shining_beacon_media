// A strip staged as a conversation: the camera goes to the two people talking, the one speaking turns to whom they speak to,
// everyone's eyes follow the speaker, the others react, a line can be cut off, and a balloon points at whoever says it.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CrewFloor } from "../components/StudioCrew.tsx";
import { beats, REACT_MS, sayMs, type Strip } from "../lib/backstage.ts";
import { pickVisit } from "../lib/crew.ts";
import reactions from "../lib/reactions.json";

const DAY = "2026-12-28", rand = () => 0.42;
const strip = (lines: Strip["lines"]): Strip => ({ date: DAY, showId: "yea-or-nay", clock: null, today: "A day.", lines, facts: [] });
const talk = strip([
  { who: "becs", says: "Good evening, crew." },
  { who: "dot", says: "In ten, nine, eight—", to: "mags", cut: true },
  { who: "mags", says: "Dot, the door is open. They can hear you.", to: "dot", reacts: [{ who: "kenji", how: "freezes" }] },
  { who: "dot", says: "They can hear the countdown?" },
  { who: "kenji", says: "We all can, from New York.", to: "dot", reacts: [{ who: "mags", how: "laughs" }, { who: "dot", how: "sighs" }] },
  { who: "becs", says: "For the record, it is the third time today." },
]);

describe("the beats of a strip", () => {
  const played = () => beats(talk.lines);

  test("open and close on the wide shot, and go to the two people talking between", () => {
    expect(played().map((b) => b.shot)).toEqual([
      { kind: "wide" },
      { kind: "two", who: "dot", to: "mags" },
      { kind: "two", who: "dot", to: "mags" },
      { kind: "two", who: "dot", to: "mags" },
      { kind: "two", who: "kenji", to: "dot" },
      { kind: "wide" },
    ]);
  });

  test("keep the two-shot for a line said by one of the two, and go wide for anyone else with no one to speak to", () => {
    const lines = [talk.lines[0]!, talk.lines[2]!, talk.lines[3]!, { who: "walt", says: "Cable coming through." }, talk.lines[5]!];
    expect(beats(lines).map((b) => b.shot.kind)).toEqual(["wide", "two", "two", "wide", "wide"]);
  });

  test("clip a line that is cut off, so the next starts at once on the same shot", () => {
    expect(played()[1]!.ms).toBeLessThan(sayMs(talk.lines[1]!));
    expect(played()[1]!.ms).toBeGreaterThanOrEqual(1500);
    const cut = beats([{ who: "becs", says: "Noted." }, { who: "dot", says: "Walt, the cable is—", to: "walt", cut: true },
      { who: "walt", says: "Under the rail.", to: "dot" }, { who: "dot", says: "Fine." }, { who: "becs", says: "Noted again." }]);
    expect(cut[2]!.shot).toEqual(cut[1]!.shot);
  });

  test("give a line the others react to a short beat after it, and a line still its time to be read", () => {
    expect(played()[2]!.react).toBe(REACT_MS);
    expect(REACT_MS).toBe(600);
    expect(played()[3]!.react).toBe(0);
    expect(played()[3]!.ms).toBe(sayMs(talk.lines[3]!));
  });
});

describe("the floor while a line is said", () => {
  const visit = pickVisit("yea-or-nay", DAY, rand, talk);
  const at = (n: number | null) => renderToStaticMarkup(<CrewFloor showId="yea-or-nay" visit={visit} walkers={[]} line={n === null ? null : talk.lines[n]!} />);
  const spot = (who: string) => (who === "becs" ? visit.becsAt : visit.crew.find((c) => c.person.id === who)!.at);
  const toward = (from: string, to: string) => String(Math.sign(spot(to) - spot(from)));
  /** the attributes on someone's figure in the crew layer */
  const figure = (html: string, who: string) => html.split('data-layer="front"')[0]!.match(new RegExp(`<div[^>]*data-person="${who}"[^>]*>`))![0];

  test("gives everyone on the floor two eyes", () => {
    const html = at(null);
    expect((html.match(/data-eyes/g) ?? []).length).toBeGreaterThanOrEqual(visit.crew.length);
  });

  test("has the others look at whoever is speaking, and the speaker at whom they speak to", () => {
    const html = at(2);
    expect(figure(html, "dot")).toContain(`data-look="${toward("dot", "mags")}"`);
    expect(figure(html, "kenji")).toContain(`data-look="${toward("kenji", "mags")}"`);
    expect(figure(html, "mags")).toContain(`data-look="${toward("mags", "dot")}"`);
    expect(figure(at(5), "dot")).toContain(`data-look="${toward("dot", "becs")}"`);
  });

  test("turns the speaker toward whom they speak to, and only then", () => {
    expect(figure(at(2), "mags")).toContain("data-turn");
    expect(figure(at(3), "dot")).not.toContain("data-turn");
  });

  test("has each of the others react as the line says, and nobody else", () => {
    const html = at(4);
    expect(figure(html, "mags")).toContain('data-react="laughs"');
    expect(figure(html, "dot")).toContain('data-react="sighs"');
    expect(figure(html, "kenji")).not.toContain("data-react");
    expect(at(3)).not.toContain("data-react");
  });

  test("has everyone look ahead when nobody is speaking", () => {
    for (const { person } of visit.crew) expect(figure(at(null), person.id)).toContain('data-look="0"');
  });

  test("points a balloon at whoever says it, and leaves a caption without one", () => {
    expect(at(2).split('data-layer="front"')[1]).toMatch(/data-bubble="says" data-tail/);
    expect(at(5).split('data-layer="front"')[1]).toMatch(/data-bubble="says" data-tail/);
    const passing = renderToStaticMarkup(<CrewFloor showId="yea-or-nay" visit={{ ...visit, crew: visit.crew.filter((c) => c.person.id !== "walt") }}
      walkers={[]} line={{ who: "walt", does: "The cable disappears down a staircase." }} />);
    expect(passing).toContain("data-caption");
    expect(passing).not.toContain("data-tail");
  });
});

describe("the studio's drawings", () => {
  const css = readFileSync(new URL("../components/StudioBackdrop.module.css", import.meta.url), "utf8");
  const moving = css.slice(css.indexOf("prefers-reduced-motion: no-preference"));

  test("have a way to draw every reaction the check lets a strip ask for, and only while motion is on", () => {
    for (const how of reactions) expect(moving, how).toContain(`[data-react="${how}"]`);
    expect(css.slice(0, css.indexOf("prefers-reduced-motion: no-preference"))).not.toContain("data-react");
  });

  test("turn a speaker, and point a balloon's tail, while motion is on", () => {
    expect(moving).toContain("[data-turn]");
    expect(moving).toMatch(/\[data-tail\]::after/);
  });
});

test("the studio plays a strip by its beats: each line's shot, its time, and the beat after it", () => {
  const crew = readFileSync(new URL("../components/StudioCrew.tsx", import.meta.url), "utf8");
  expect(crew).toContain("beats(lines)");
  expect(crew).toMatch(/beat\.ms \+ beat\.react/);
});
