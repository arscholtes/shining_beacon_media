// A strip playing in its studio: the cast stand together there and nowhere else, and each line is over whoever says it.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CrewFloor } from "../components/StudioCrew.tsx";
import { sayMs, type Strip } from "../lib/backstage.ts";
import { DESK_SPOT, STUDIOS } from "../lib/studios.ts";
import { pickVisit } from "../lib/crew.ts";

const DAY = "2026-12-28", rand = () => 0.42;
const strip = (showId: string, lines: Strip["lines"]): Strip => ({ date: DAY, showId, clock: null, today: "A day.", lines, facts: [] });
const talk = strip("yea-or-nay", [{ who: "dot", says: "Ten." }, { who: "mags", says: "Dot." }, { who: "kenji", says: "Hello?" },
  { who: "walt", does: "Walt crosses." }, { who: "becs", says: "Good evening." }, { who: "dot", does: "Dot points." }]);
const ids = (show: string, s: Strip | null) => { const v = pickVisit(show, DAY, rand, s); return { crew: v.crew.map((c) => c.person.id), walkers: v.walkers.map((p) => p.id) }; };

describe("on the day of a strip", () => {
  test("its cast are in its studio, whoever's shift it was, with the shift's own people still at work", () => {
    const here = ids("yea-or-nay", talk);
    expect(here.crew).toEqual(expect.arrayContaining(["dot", "mags", "kenji", "nadia"]));
    expect(here.walkers).toEqual(["walt"]);
  });

  test("they are nowhere else, except Kenji, who is on a call from New York", () => {
    for (const show of Object.keys(STUDIOS).filter((id) => id !== "yea-or-nay")) {
      const there = ids(show, talk);
      for (const id of ["dot", "mags", "walt"]) expect([...there.crew, ...there.walkers], `${id} in ${show}`).not.toContain(id);
    }
    expect(ids("among-nations", talk).crew).toContain("kenji");
    expect(pickVisit("yea-or-nay", DAY, rand, talk).crew.find((c) => c.person.id === "kenji")!.onCall).toBe(true);
    expect(pickVisit("among-nations", DAY, rand, talk).crew.find((c) => c.person.id === "kenji")!.onCall).toBeFalsy();
  });

  test("those talking stand close enough to be in shot together, becs with them, and nobody on top of anybody", () => {
    const v = pickVisit("yea-or-nay", DAY, rand, talk);
    const talking = v.crew.filter((c) => ["dot", "mags", "kenji"].includes(c.person.id)).map((c) => c.at).concat(v.becsAt);
    expect(Math.max(...talking) - Math.min(...talking)).toBeLessThanOrEqual(1200);
    const all = v.crew.map((c) => c.at).concat(v.becsAt).sort((a, b) => a - b);
    for (let i = 1; i < all.length; i++) expect(all[i]! - all[i - 1]!).toBeGreaterThanOrEqual(230);
  });

  test("in New York they stand past Kenji's desk", () => {
    const v = pickVisit("among-nations", DAY, rand, strip("among-nations", [{ who: "kenji", says: "Team?" }, { who: "becs", says: "Yes." }, { who: "theo", says: "And here…" }]));
    expect(v.crew.find((c) => c.person.id === "kenji")!.at).toBe(DESK_SPOT);
    expect(v.crew.find((c) => c.person.id === "theo")!.at).toBeGreaterThan(DESK_SPOT + 300);
    expect(v.becsAt).toBeGreaterThan(DESK_SPOT + 300);
  });

  test("a person with the cable who has something to say stands and says it", () => {
    const v = ids("the-several-states", strip("the-several-states", [{ who: "walt", says: "Find out where this goes." }]));
    expect(v.crew).toContain("walt");
    expect(v.walkers).not.toContain("walt");
  });

  test("with no strip, or an earlier day's, the floor is the plain shift", () => {
    expect(ids("yea-or-nay", null).crew).toEqual(["dot", "nadia"]);
  });
});

describe("a line in the studio", () => {
  const visit = pickVisit("yea-or-nay", DAY, rand, talk);
  const at = (n: number | null) => renderToStaticMarkup(<CrewFloor showId="yea-or-nay" visit={visit} walkers={[]} line={n === null ? null : talk.lines[n]!} />);
  const over = (html: string, who: string) => new RegExp(`data-person="${who}"(?:(?!data-person=).)*data-bubble`, "s").test(html);

  test("is over the one who says it, and over nobody else", () => {
    expect(over(at(1), "mags")).toBe(true);
    expect(at(1).match(/data-bubble/g)).toHaveLength(1);
    expect(over(at(4), "becs")).toBe(true);
    expect(at(null)).not.toContain("data-bubble");
  });

  test("tells a stage direction from speech", () => {
    expect(at(5)).toContain('data-bubble="does"');
    expect(at(1)).toContain('data-bubble="says"');
  });

  test("is in front of every prop, so a camera or a crane never covers what someone says", () => {
    for (let turn = 0; turn < talk.lines.length; turn++) {
      const [behind, front] = at(turn).split('data-layer="front"');
      if (!at(turn).includes("data-bubble")) continue;
      expect(behind).not.toContain("data-bubble");
      expect(front).toContain("data-bubble");
    }
    expect(at(1).split('data-layer="front"')).toHaveLength(2);
  });

  test("about someone only passing through is a caption in front of the room, since they have no spot on the floor to hold it", () => {
    const passing = { who: "walt", does: "The cable disappears down a staircase." };
    const html = renderToStaticMarkup(<CrewFloor showId="yea-or-nay" visit={{ ...visit, crew: visit.crew.filter((c) => c.person.id !== "walt") }} walkers={[]} line={passing} />);
    expect(html.split('data-layer="front"')[1]).toMatch(/data-caption[^>]*>(?:<p[^>]*>)?The cable disappears down a staircase\./);
    expect(html.match(/data-bubble/g)).toHaveLength(1);
    expect(at(1)).not.toContain("data-caption");
  });

  test("is shown while they cross, not only acted", () => {
    const crew = readFileSync(new URL("../components/StudioCrew.tsx", import.meta.url), "utf8");
    expect(crew).toMatch(/if \(crossing\.current\(said\.who\)\) \{ setLine\(said\);/);
  });

  test("stays up long enough to read", () => {
    expect(sayMs({ who: "dot", says: "Ten." })).toBe(3000);
    expect(sayMs({ who: "dot", says: "word ".repeat(20).trim() })).toBeGreaterThan(8000);
  });
});

test("a show's page hands its studio the day's strip", () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
  expect(read("../app/shows/[id]/page.tsx")).toContain("stripsOfWeek(mondayOf(today), today)");
  expect(read("../components/ShowPageView.tsx")).toContain("<StudioBackdrop showId={show.id} strip={strip} />");
  expect(read("../components/StudioBackdrop.tsx")).toContain("<StudioCrew showId={showId} strip={strip} />");
});
