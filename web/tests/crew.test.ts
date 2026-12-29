// The studios' crew: twenty people who each look the same every day, work in one studio at a time, and take days off.
import { describe, expect, test } from "vitest";
import { CREW, nextAcross, shiftOn, studioOn, tag } from "../lib/crew.ts";
import { STUDIOS } from "../lib/studios.ts";

const IDS = Object.keys(STUDIOS);
const DAYS = Array.from({ length: 56 }, (_, i) => new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10));
const who = (id: string) => CREW.find((p) => p.id === id)!;

describe("the roster", () => {
  test("is the story's ten and the ten hired beside them, no two with the same name or the same look", () => {
    expect(CREW.map((p) => p.id)).toEqual(["dot", "rigby", "mags", "theo", "june", "walt", "kenji", "rosa", "benny", "sam",
      "nadia", "leon", "desmond", "omar", "ike", "priya", "marta", "tess", "wren", "gus"]);
    expect(new Set(CREW.map((p) => p.name)).size).toBe(20);
    expect(new Set(CREW.map((p) => JSON.stringify(p.look))).size).toBe(20);
  });

  test("labels each with a name and a job", () => {
    expect(tag(who("dot"))).toBe("Dot - Floor Director");
    expect(tag(who("walt"))).toBe("Walt - Cable");
    expect(tag(who("kenji"))).toBe("Kenji - New York Desk");
  });
});

describe("a day's shifts", () => {
  test("put nobody in two studios at once, and leave no studio empty", () => {
    for (const day of DAYS) {
      const everyone = IDS.flatMap((id) => shiftOn(id, day).map((p) => p.id));
      expect(new Set(everyone).size, day).toBe(everyone.length);
      for (const id of IDS) expect(shiftOn(id, day).length, `${id} on ${day}`).toBeGreaterThan(0);
    }
  });

  test("say what Kenji's desk screen shows: papers to read, and no game", () => {
    expect(CREW.find((p) => p.id === "kenji")!.about).toBe("Works the one studio outside Washington. Reads every treaty to the last footnote. Insists the footnotes are where the good parts are.");
  });

  test("give a studio about two people a day", () => {
    const each = DAYS.flatMap((day) => IDS.map((id) => shiftOn(id, day).length));
    expect(each.reduce((a, b) => a + b) / each.length).toBeGreaterThan(1.8);
  });

  test("keep days off, and send the relief in only for the person they cover", () => {
    const [monday, tuesday, wednesday, , , saturday] = DAYS;
    expect(studioOn(who("dot"), monday!)).toBe("yea-or-nay");
    expect(studioOn(who("rosa"), monday!)).toBeNull();
    expect(studioOn(who("dot"), tuesday!)).toBeNull();
    expect(studioOn(who("rosa"), tuesday!)).toBe("yea-or-nay");
    expect(studioOn(who("benny"), saturday!)).toBe("faithfully-executed");
    expect(studioOn(who("sam"), wednesday!)).toBe("the-several-states");
  });

  test("keep Kenji in New York, and take Walt through every studio in a run of days", () => {
    for (const day of DAYS) expect([null, "among-nations"]).toContain(studioOn(who("kenji"), day));
    expect(new Set(DAYS.map((day) => studioOn(who("walt"), day)).filter(Boolean))).toEqual(new Set(IDS));
  });

  test("have the first week's story cast at work on the days they appear", () => {
    const story: Record<string, string[]> = {
      "2026-12-28": ["dot", "mags", "kenji", "theo", "walt"], "2026-12-29": ["mags", "june"], "2026-12-30": ["kenji", "theo"],
      "2026-12-31": ["mags", "rigby", "theo", "walt", "june"], "2027-01-01": ["rigby", "dot", "theo", "walt", "june"],
      "2027-01-02": ["dot", "mags"], "2027-01-03": ["mags", "kenji", "june", "theo", "dot", "walt", "rigby"],
    };
    for (const [day, cast] of Object.entries(story)) for (const id of cast) expect(studioOn(who(id), day), `${id} on ${day}`).not.toBeNull();
  });
});

describe("crossing the floor with the cable", () => {
  const walt = CREW.find((p) => p.id === "walt")!, dot = CREW.find((p) => p.id === "dot")!;

  test("is whoever's turn it is", () => {
    expect(nextAcross([walt, dot], new Set(), 0)).toBe(walt);
    expect(nextAcross([walt, dot], new Set(), 3)).toBe(dot);
  });

  test("never puts the same person on the floor twice", () => {
    expect(nextAcross([walt], new Set(["walt"]), 4)).toBeNull();
    expect(nextAcross([walt, dot], new Set(["walt"]), 0)).toBe(dot);
    expect(nextAcross([walt, dot], new Set(["walt", "dot"]), 0)).toBeNull();
  });
});
