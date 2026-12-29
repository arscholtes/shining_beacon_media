// Which strips the Backstage page shows: approved, and not before their day.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { filmedStrips, soFar, stripOn, stripsIn, stripsOfWeek, stripSpan } from "../lib/db/backstage.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

const LINES = [{ who: "dot", says: "Ten." }];
const FACTS = [{ says: "The House meets.", from: "/floor" }];
async function seed(q: typeof sql): Promise<void> {
  for (const [day, editor] of [["2026-10-27", "An Editor"], ["2026-11-02", "An Editor"], ["2026-11-03", null], ["2026-11-04", "An Editor"], ["2026-11-06", "An Editor"]] as const) {
    await q`insert into editorial.backstage_strip (strip_date, show_id, clock, today, lines, facts, writer, approved_by)
            values (${day}, 'yea-or-nay', '9:59 a.m.', 'The House meets.', ${q.json(LINES)}, ${q.json(FACTS)}, 'backstage', ${editor})`;
  }
}

describe("a week of strips", () => {
  test("is the approved ones up to today, newest first; a draft and tomorrow's are left out", () => inRolledBackTransaction(async (tx) => {
    await seed(tx);
    const week = await stripsOfWeek("2026-11-02", "2026-11-05", tx);
    expect(week.map((s) => s.date)).toEqual(["2026-11-04", "2026-11-02"]);
    expect(week[0]).toEqual({ date: "2026-11-04", showId: "yea-or-nay", clock: "9:59 a.m.", today: "The House meets.", lines: LINES, facts: FACTS, youtubeId: null });
  }));

  test("the story runs from its first strip to its newest one shown so far", () => inRolledBackTransaction(async (tx) => {
    await seed(tx);
    expect(await stripSpan("2026-11-05", tx)).toEqual({ first: "2026-10-27", newest: "2026-11-04" });
    expect(await stripSpan("2026-10-01", tx)).toBeNull();
  }));
});

describe("the story in one studio", () => {
  test("is every approved strip set there up to today, newest first", () => inRolledBackTransaction(async (tx) => {
    await seed(tx);
    await tx`update editorial.backstage_strip set show_id = 'so-ordered' where strip_date = '2026-11-02'`;
    expect((await stripsIn("yea-or-nay", "2026-11-05", tx)).map((s) => s.date)).toEqual(["2026-11-04", "2026-10-27"]);
    expect((await stripsIn("so-ordered", "2026-11-05", tx)).map((s) => s.date)).toEqual(["2026-11-02"]);
    expect(await stripsIn("among-nations", "2026-11-05", tx)).toEqual([]);
  }));

  test("opens with the newest approved words, from their Monday on", () => inRolledBackTransaction(async (tx) => {
    for (const [week, words, editor] of [["2026-10-26", "The first week.", "An Editor"], ["2026-11-02", "The second week.", "An Editor"], ["2026-11-09", "A draft.", null], ["2026-11-16", "Next week.", "An Editor"]] as const) {
      await tx`insert into editorial.backstage_so_far (show_id, week, words, writer, approved_by) values ('yea-or-nay', ${week}, ${words}, 'backstage', ${editor})`;
    }
    expect(await soFar("yea-or-nay", "2026-11-01", tx)).toBe("The first week.");
    expect(await soFar("yea-or-nay", "2026-11-12", tx)).toBe("The second week.");
    expect(await soFar("yea-or-nay", "2026-10-01", tx)).toBeNull();
    expect(await soFar("so-ordered", "2026-11-12", tx)).toBeNull();
  }));
});

describe("the strip of one day, for its film", () => {
  test("is there once it is approved and its day has come, and not before", () => inRolledBackTransaction(async (tx) => {
    await seed(tx);
    expect((await stripOn("2026-11-02", "2026-11-05", tx))?.date).toBe("2026-11-02");
    expect(await stripOn("2026-11-06", "2026-11-05", tx)).toBeNull();
    expect((await stripOn("2026-11-06", "9999-12-31", tx))?.date).toBe("2026-11-06");
    expect(await stripOn("2026-11-03", "9999-12-31", tx)).toBeNull();
    expect(await stripOn("2026-11-01", "2026-11-05", tx)).toBeNull();
  }));
});

test("the archive is every strip with a video up to today, from every studio, newest first", () => inRolledBackTransaction(async (tx) => {
  await seed(tx);
  await tx`update editorial.backstage_strip set youtube_id = 'aaaaaaaaaaa' where strip_date in ('2026-10-27', '2026-11-04', '2026-11-06')`;
  await tx`update editorial.backstage_strip set show_id = 'so-ordered' where strip_date = '2026-10-27'`;
  expect((await filmedStrips("2026-11-05", tx)).map((s) => [s.date, s.showId, s.youtubeId])).toEqual([["2026-11-04", "yea-or-nay", "aaaaaaaaaaa"], ["2026-10-27", "so-ordered", "aaaaaaaaaaa"]]);
}));
