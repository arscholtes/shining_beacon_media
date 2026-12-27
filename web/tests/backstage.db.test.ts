// Which strips the Backstage page shows: approved, and not before their day.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { stripsOfWeek, stripSpan } from "../lib/db/backstage.ts";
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
    expect(week[0]).toEqual({ date: "2026-11-04", showId: "yea-or-nay", clock: "9:59 a.m.", today: "The House meets.", lines: LINES, facts: FACTS });
  }));

  test("the story runs from its first strip to its newest one shown so far", () => inRolledBackTransaction(async (tx) => {
    await seed(tx);
    expect(await stripSpan("2026-11-05", tx)).toEqual({ first: "2026-10-27", newest: "2026-11-04" });
    expect(await stripSpan("2026-10-01", tx)).toBeNull();
  }));
});
