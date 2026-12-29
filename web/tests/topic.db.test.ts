// What a topic's tab and page read: the open topics, and for one topic its bills as the record has them and their roll calls.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { openTopics, topicPage } from "../lib/db/topic.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

/** Two topics, one closed, over three bills and three roll calls; one bill and one roll call belong to no topic. */
async function seedTopics(q: typeof sql): Promise<void> {
  await seedIndiana(q);
  await q`insert into public_record.bill (id, body_id, identifier, title, short_title, introduced, law_number, status_text) values
    ('us-119-hr-1', 'us-house', 'H.R. 1', 'A made-up stopgap', null, '2026-07-01', '119-900', 'Became Public Law No: 119-900.'),
    ('us-119-hr-2', 'us-house', 'H.R. 2', 'A made-up spending bill', 'Spending Act', '2026-05-01', null, 'Received in the Senate.'),
    ('us-119-hr-3', 'us-house', 'H.R. 3', 'A bill in no topic', null, '2026-06-01', null, 'Referred to committee.')`;
  await q`insert into public_record.bill_action (bill_id, date, description, action_code, source_system) values
    ('us-119-hr-1', '2026-09-02', 'Became Public Law No: 119-900.', '36000', 'Library of Congress'),
    ('us-119-hr-2', '2026-07-29', 'Received in the Senate.', 'H14000', 'Library of Congress')`;
  await q`insert into public_record.vote_event (id, body_id, bill_id, date, time, roll_number, question, result, yea, nay, not_voting) values
    ('us-119-2-h-10', 'us-house', 'us-119-hr-1', '2026-09-01', '14:05', 10, 'On Passage', 'Passed', 370, 48, 14),
    ('us-119-2-h-11', 'us-house', 'us-119-hr-2', '2026-07-15', '11:00', 11, 'On Passage', 'Passed', 217, 209, 5),
    ('us-119-2-h-12', 'us-house', 'us-119-hr-3', '2026-10-01', '11:00', 12, 'On Passage', 'Passed', 300, 100, 30)`;
  await q`insert into editorial.topic (id, name, kicker, line, key_date, key_date_label, key_date_source, opened_by, opened_at, closed_at) values
    ('budget', 'The War Over Budget', 'Art. I, Sec. 9', 'A made-up line.', '2026-12-11', 'Funding runs through', 'https://example.org/law', 'A. Made-up Editor', '2026-12-01', null),
    ('older', 'An older fight', null, null, null, null, null, 'A. Made-up Editor', '2026-01-01', '2026-02-01'),
    ('second', 'A second open topic', null, null, null, null, null, 'A. Made-up Editor', '2026-12-05', null)`;
  await q`insert into editorial.topic_bill (topic_id, bill_id, added_by) values
    ('budget', 'us-119-hr-1', 'A. Made-up Editor'), ('budget', 'us-119-hr-2', 'A. Made-up Editor'), ('older', 'us-119-hr-3', 'A. Made-up Editor')`;
}

describe("the topics that have a tab", () => {
  test("are the open ones, in the order they were opened", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    expect(await openTopics(tx)).toEqual([
      { id: "budget", name: "The War Over Budget", kicker: "Art. I, Sec. 9" }, { id: "second", name: "A second open topic", kicker: null }]);
  }));
});

describe("a topic's page", () => {
  test("gives the topic as its editor wrote it, with its dated fact and the link it comes from", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    const page = await topicPage("budget", tx);
    expect(page?.topic).toEqual({ id: "budget", name: "The War Over Budget", kicker: "Art. I, Sec. 9", line: "A made-up line.",
      keyDate: "2026-12-11", keyDateLabel: "Funding runs through", keyDateSource: "https://example.org/law", closed: false });
  }));

  test("lists its bills as the record has them, the newest step first", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    const page = await topicPage("budget", tx);
    expect(page?.bills.map((b) => [b.identifier, b.title, b.lawNumber, b.statusText, b.lastAction])).toEqual([
      ["H.R. 1", "A made-up stopgap", "119-900", "Became Public Law No: 119-900.", "2026-09-02"],
      ["H.R. 2", "A made-up spending bill", null, "Received in the Senate.", "2026-07-29"]]);
    expect(page?.bills.every((b) => b.step >= 1 && b.stepName.length > 0)).toBe(true);
  }));

  test("lists the roll calls on its bills and on no other, the newest first", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    const page = await topicPage("budget", tx);
    expect(page?.votes.map((v) => [v.id, v.result, v.yea, v.nay, v.bill?.identifier])).toEqual([
      ["us-119-2-h-10", "Passed", 370, 48, "H.R. 1"], ["us-119-2-h-11", "Passed", 217, 209, "H.R. 2"]]);
  }));

  test("stays for a closed topic, and is nothing for a topic that was never opened", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    expect((await topicPage("older", tx))?.topic.closed).toBe(true);
    expect(await topicPage("no-such-topic", tx)).toBeNull();
  }));

  test("gives what is known in the order it happened, then what is not known, and nothing that was withdrawn", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    const by = "A. Made-up General", url = "https://example.org/a", editor = "A. Made-up Editor";
    await tx`insert into editorial.topic_fact (topic_id, day, clock, says, said_by, source_url, war_powers_step, added_by, withdrawn_by, withdrawn_at) values
      ('budget', null, null, 'What is not known.', null, null, null, ${editor}, null, null),
      ('budget', '2026-12-28', '06:43', 'Third.', ${by}, ${url}, null, ${editor}, null, null),
      ('budget', '2026-12-28', null, 'Fourth, at no known time.', ${by}, ${url}, null, ${editor}, null, null),
      ('budget', '2026-12-28', '01:57', 'Second.', ${by}, ${url}, 'hostilities', ${editor}, null, null),
      ('budget', '2026-12-27', '23:00', 'First.', ${by}, ${url}, null, ${editor}, null, null),
      ('budget', '2026-12-28', '02:00', 'Withdrawn.', ${by}, ${url}, null, ${editor}, ${editor}, now()),
      ('second', '2026-12-28', '02:00', 'Another topic.', ${by}, ${url}, null, ${editor}, null, null)`;
    const page = await topicPage("budget", tx);
    expect(page?.facts.map((f) => f.says)).toEqual(["First.", "Second.", "Third.", "Fourth, at no known time.", "What is not known."]);
    expect(page?.facts[1]).toMatchObject({ day: "2026-12-28", clock: "01:57", saidBy: by, source: url, step: "hostilities" });
  }));

  test("lists the government notices its words find, the newest first, with when each office last answered", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    await tx`update editorial.topic set watch_words = array['stopgap'] where id = 'budget'`;
    await tx`insert into public_record.source (id, name, url) values ('official-made-up', 'A made-up office', 'https://example.org/made-up'), ('official-silent', 'A silent office', 'https://example.org/silent')`;
    await tx`insert into public_record.official_notice (url, source_id, title, day, clock) values
      ('https://example.org/1', 'official-made-up', 'A made-up stopgap notice', '2026-12-02', '09:00'), ('https://example.org/2', 'official-made-up', 'A second stopgap notice', '2026-12-03', null),
      ('https://example.org/3', 'official-made-up', 'Something else', '2026-12-04', '09:00')`;
    await tx`insert into public_record.fetch_log (source_id, url, status, requested_at) values
      ('official-made-up', 'https://example.org/feed', 200, '2026-12-28T20:00:00Z'), ('official-made-up', 'https://example.org/feed', 304, '2026-12-28T20:15:00Z'),
      ('official-made-up', 'https://example.org/feed', 403, '2026-12-28T20:30:00Z'), ('official-silent', 'https://example.org/feed2', 403, '2026-12-28T20:30:00Z')`;
    const official = (await topicPage("budget", tx))!.official!;
    expect(official.notices.map((n) => [n.title, n.office, n.day, n.clock, n.url])).toEqual([
      ["A second stopgap notice", "A made-up office", "2026-12-03", null, "https://example.org/2"], ["A made-up stopgap notice", "A made-up office", "2026-12-02", "09:00", "https://example.org/1"]]);
    expect(official.offices).toEqual([{ name: "A made-up office", answered: Date.parse("2026-12-28T20:15:00Z"), page: "https://example.org/made-up" }, { name: "A silent office", answered: null, page: "https://example.org/silent" }]);
  }));

  test("has no notices for a topic that watches for no words", () => inRolledBackTransaction(async (tx) => {
    await seedTopics(tx);
    expect((await topicPage("budget", tx))!.official).toBeNull();
  }));
});
