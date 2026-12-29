// The War Monitor's votes: the roll calls on the bills an editor has put in the war-powers topic, as the record has them.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { happeningNow, warPowersVotes } from "../lib/db/war-monitor.ts";
import { WAR_POWERS_TOPIC } from "../lib/war-monitor.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** Two made-up war-powers resolutions in the topic, each with a roll call, and one bill with a roll call outside it. */
async function seedWarPowers(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.bill (id, body_id, identifier, title) values
    ('us-119-hconres-900', 'us-house', 'H.Con.Res. 900', 'A made-up resolution to remove forces from one place'),
    ('us-119-sjres-901', 'us-senate', 'S.J.Res. 901', 'A made-up resolution to remove forces from another'),
    ('us-119-hr-902', 'us-house', 'H.R. 902', 'A made-up bill in no topic')`;
  await q`insert into public_record.vote_event (id, body_id, bill_id, date, roll_number, question, result, yea, nay, not_voting) values
    ('us-119-2-h-900', 'us-house', 'us-119-hconres-900', '2026-12-10', 900, 'On Agreeing to the Resolution', 'Passed', 213, 208, 11),
    ('us-119-2-s-901', 'us-senate', 'us-119-sjres-901', '2026-06-16', 901, 'On the Motion to Discharge', 'Motion to Discharge Rejected', 47, 48, 5),
    ('us-119-2-h-902', 'us-house', 'us-119-hr-902', '2026-11-01', 902, 'On Passage', 'Passed', 300, 100, 32)`;
  await q`insert into editorial.topic (id, name, opened_by) values (${WAR_POWERS_TOPIC}, 'War powers', 'A. Made-up Editor')`;
  await q`insert into editorial.topic_bill (topic_id, bill_id, added_by) values
    (${WAR_POWERS_TOPIC}, 'us-119-hconres-900', 'A. Made-up Editor'), (${WAR_POWERS_TOPIC}, 'us-119-sjres-901', 'A. Made-up Editor')`;
}

describe("the War Monitor's votes", () => {
  test("are the roll calls on the war-powers topic's bills, the newest first, with the source's result", () => inRolledBackTransaction(async (tx) => {
    await seedWarPowers(tx);
    expect((await warPowersVotes(tx))?.map((v) => [v.id, v.result, v.yea, v.nay])).toEqual([
      ["us-119-2-h-900", "Passed", 213, 208], ["us-119-2-s-901", "Motion to Discharge Rejected", 47, 48]]);
  }));

  test("are none until an editor opens the war-powers topic", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    expect(await warPowersVotes(tx)).toBeNull();
  }));
});

describe("what is happening now", () => {
  test("is every open topic whose facts say U.S. forces entered hostilities, the newest first", () => inRolledBackTransaction(async (tx) => {
    await seedWarPowers(tx);
    await tx`insert into editorial.topic (id, name, opened_by, opened_at, closed_at) values
      ('one', 'One made-up place', 'A. Made-up Editor', '2026-12-01', null), ('two', 'A second made-up place', 'A. Made-up Editor', '2026-12-02', null),
      ('over', 'A closed one', 'A. Made-up Editor', '2026-12-03', '2026-12-20'), ('quiet', 'No force used', 'A. Made-up Editor', '2026-12-04', null)`;
    await tx`insert into editorial.topic_fact (topic_id, day, clock, says, said_by, source_url, war_powers_step, added_by)
      select id, '2026-12-05', '01:00', 'A made-up fact.', 'Example News', 'https://example.org/a', case when id <> 'quiet' then 'hostilities' end, 'A. Made-up Editor'
      from editorial.topic where id in ('one', 'two', 'over', 'quiet')`;
    expect((await happeningNow(tx)).map((page) => page.topic.id)).toEqual(["two", "one"]);
  }));

  test("is nothing until an editor says so", () => inRolledBackTransaction(async (tx) => {
    await seedWarPowers(tx);
    expect(await happeningNow(tx)).toEqual([]);
  }));
});
