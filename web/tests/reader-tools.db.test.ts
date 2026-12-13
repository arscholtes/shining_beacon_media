// What the reader tools read: search across members, bills and committees, and a calendar week of sittings and roll calls.
import { afterAll, describe, expect, test } from "vitest";
import { calendarWeek } from "../lib/db/calendar.ts";
import { sql } from "../lib/db/client.ts";
import { search } from "../lib/db/search.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** The Indiana people, three bills, two committees, two sittings and three roll calls in one week. */
async function seedTools(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.bill (id, body_id, session, identifier, title, short_title) values
    ('us-119-hr-2', 'us-house', '119', 'H.R. 2', 'To secure the border', 'Secure the Border Act'),
    ('us-119-hr-20', 'us-house', '119', 'H.R. 20', 'Another bill', null),
    ('us-118-hr-2', 'us-house', '118', 'H.R. 2', 'An older border bill', null)`;
  await q`insert into public_record.committee (id, body_id, name) values ('c-ag', 'us-house', 'Agriculture'), ('c-pct', 'us-house', '100% Committee')`;
  await q`insert into public_record.source (id, name, url) values ('test', 'Test', null)`;
  await q`insert into public_record.floor_day (body_id, convened_at, legislative_day, adjourned_at, source_id) values
    ('us-house', '2026-11-17T10:00:00', 1, '2026-11-17T18:00:00', 'test'), ('us-senate', '2026-11-18T09:30:00', 1, null, 'test')`;
  await q`insert into public_record.vote_event (id, body_id, congress, session, date, roll_number, question, result, source_id) values
    ('us-119-2-h-40', 'us-house', 119, 2, '2026-11-17', 40, 'On Passage', 'Passed', 'test'),
    ('us-119-2-h-41', 'us-house', 119, 2, '2026-11-17', 41, 'On Motion to Recommit', 'Failed', 'test'),
    ('us-119-2-s-90', 'us-senate', 119, 2, '2026-11-18', 90, 'On the Cloture Motion', 'Agreed to', 'test'),
    ('us-119-2-h-39', 'us-house', 119, 2, '2026-11-13', 39, 'Last week', 'Passed', 'test')`;
}

describe("search", () => {
  test("finds members by name, with the office of their latest term", () => inRolledBackTransaction(async (tx) => {
    await seedTools(tx);
    expect((await search("rita", 10, tx)).members).toEqual([{ id: "p-rep", name: "Rita Rep", office: "Representative" }]);
  }));

  test("puts a bill whose number matches first, newest Congress first, then bills whose title matches", () => inRolledBackTransaction(async (tx) => {
    await seedTools(tx);
    expect((await search("hr 2", 10, tx)).bills.map((b) => b.id)).toEqual(["us-119-hr-2", "us-118-hr-2"]);
    expect((await search("border", 10, tx)).bills.map((b) => b.id)).toEqual(["us-119-hr-2", "us-118-hr-2"]);
  }));

  test("finds a bill by the name it was introduced under, and gives it by its current title", () => inRolledBackTransaction(async (tx) => {
    await seedTools(tx);
    expect((await search("secure the border act", 10, tx)).bills).toEqual([{ id: "us-119-hr-2", identifier: "H.R. 2", title: "To secure the border", congress: "119" }]);
  }));

  test("finds committees by name, reading % and _ as themselves", () => inRolledBackTransaction(async (tx) => {
    await seedTools(tx);
    expect((await search("100%", 10, tx)).committees).toEqual([{ id: "c-pct", name: "100% Committee" }]);
    expect((await search("%", 10, tx)).committees.map((c) => c.id)).toEqual(["c-pct"]);
  }));

  test("reads only the first 100 characters of what was typed", () => inRolledBackTransaction(async (tx) => {
    await seedTools(tx);
    const name = "Border".repeat(16) + "Bill";
    await tx`insert into public_record.committee (id, body_id, name) values ('c-long', 'us-house', ${name})`;
    expect((await search(name + " and then a great deal more", 10, tx)).committees.map((c) => c.id)).toEqual(["c-long"]);
  }));
});

describe("a calendar week", () => {
  test("is each day's sittings and roll calls, Monday to Sunday", () => inRolledBackTransaction(async (tx) => {
    await seedTools(tx);
    const week = await calendarWeek("2026-11-16", tx);
    expect(week.map((d) => d.date)).toEqual(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"]);
    expect(week[1]).toEqual({
      date: "2026-11-17",
      sittings: [{ chamber: "U.S. House", convenedAt: "2026-11-17T10:00:00", adjournedAt: "2026-11-17T18:00:00" }],
      rollCalls: [{ id: "us-119-2-h-40", chamber: "U.S. House", question: "On Passage", result: "Passed" },
        { id: "us-119-2-h-41", chamber: "U.S. House", question: "On Motion to Recommit", result: "Failed" }],
    });
    expect(week[2]!.sittings.map((s) => s.chamber)).toEqual(["U.S. Senate"]);
    expect(week[0]).toEqual({ date: "2026-11-16", sittings: [], rollCalls: [] });
  }));
});
