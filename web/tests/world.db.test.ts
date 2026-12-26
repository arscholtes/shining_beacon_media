// What the World desk reads from the record: the Senate's resolutions of ratification, its confirmation votes on
// ambassadors and envoys, and the joint resolutions filed to block an arms sale, each picked by the source's own words.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { ambassadorVotes, armsResolutions, latestCongress, treatyVotes } from "../lib/db/world.ts";
import { inRolledBackTransaction, seedIndiana } from "./helpers/db.ts";

afterAll(() => sql.end());

type Vote = [id: string, body: string, congress: number, date: string, question: string, motion: string, result: string, threshold: string, yea: number, nay: number, bill?: string];

async function seedVotes(q: typeof sql, votes: Vote[]): Promise<void> {
  for (const [id, body, congress, date, question, motion, result, threshold, yea, nay, bill] of votes) {
    await q`insert into public_record.vote_event (id, body_id, congress, date, question, motion, result, threshold, yea, nay, bill_id, source_id)
      values (${id}, ${body}, ${congress}, ${date}, ${question}, ${motion}, ${result}, ${threshold}, ${yea}, ${nay}, ${bill ?? null}, null)`;
  }
}

describe("the Senate's treaty votes", () => {
  test("are its resolutions of ratification only, the newest first, with the Senate's words, tally and the vote required", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    await seedVotes(tx, [
      ["us-116-1-s-327", "us-senate", 116, "2019-10-22", "On the Resolution of Ratification", "Resolution of Ratification for Treaty Doc. 116-1 (North Macedonia)", "Resolution of Ratification Agreed to", "2/3", 91, 2],
      ["us-118-1-s-172", "us-senate", 118, "2023-06-22", "On the Resolution of Ratification", "Resolution of Ratification for Treaty Document No. 112-8", "Resolution of Ratification Agreed to", "2/3", 95, 2],
      ["us-118-1-s-173", "us-senate", 118, "2023-06-22", "On the Nomination", "Confirmation: A. Made-up Judge, of Indiana, to be United States District Judge", "Nomination Confirmed", "1/2", 50, 45],
      ["us-118-1-h-900", "us-house", 118, "2023-07-01", "On Passage", "A made-up bill", "Passed", "1/2", 300, 100],
    ]);
    expect(await treatyVotes(5, tx)).toEqual([
      { id: "us-118-1-s-172", date: "2023-06-22", motion: "Resolution of Ratification for Treaty Document No. 112-8", result: "Resolution of Ratification Agreed to", threshold: "2/3", yea: 95, nay: 2, sourceId: null },
      { id: "us-116-1-s-327", date: "2019-10-22", motion: "Resolution of Ratification for Treaty Doc. 116-1 (North Macedonia)", result: "Resolution of Ratification Agreed to", threshold: "2/3", yea: 91, nay: 2, sourceId: null },
    ]);
    expect((await treatyVotes(1, tx)).map((v) => v.id)).toEqual(["us-118-1-s-172"]);
  }));
});

describe("this Congress", () => {
  test("is the newest one the record holds a roll call in", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    expect(await latestCongress(tx)).toBeNull();
    await seedVotes(tx, [
      ["us-118-1-s-1", "us-senate", 118, "2023-01-10", "On the Motion", "A made-up motion", "Agreed to", "1/2", 50, 49],
      ["us-119-1-h-1", "us-house", 119, "2025-01-07", "On Passage", "A made-up bill", "Passed", "1/2", 220, 210],
    ]);
    expect(await latestCongress(tx)).toBe(119);
  }));
});

describe("the confirmation votes on ambassadors and envoys", () => {
  test("are the Senate's votes on one nomination to an ambassador's or a representative's post in the Congress asked for, the newest first", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    await seedVotes(tx, [
      ["us-119-2-s-900", "us-senate", 119, "2026-12-20", "On the Nomination", "Confirmation: A. Made-up Nominee, of Indiana, to be Ambassador of the United States of America to the Republic of Colombia", "Nomination Rejected", "1/2", 44, 54],
      ["us-119-1-s-901", "us-senate", 119, "2025-09-29", "On the Nomination", "Confirmation: B. Made-up Nominee, of Indiana, to be Representative of the United States of America to the General Assembly of the United Nations", "Nomination Confirmed", "1/2", 54, 45],
      ["us-119-1-s-902", "us-senate", 119, "2025-09-19", "On the Nomination", "Confirmation: B. Made-up Nominee, of Indiana, to be the Representative of the United States of America to the United Nations", "Nomination Confirmed", "1/2", 47, 43],
      ["us-119-1-s-903", "us-senate", 119, "2025-05-12", "On the Nomination", "Confirmation: C. Made-up Nominee, of Indiana, to be Chief of Protocol and to have the rank of Ambassador", "Nomination Confirmed", "1/2", 52, 45],
      ["us-119-1-s-904", "us-senate", 119, "2025-10-07", "On the Nomination", "Confirmation: En Bloc Nominations Provided for Under the Provisions of S. Res. 412", "Nomination Confirmed", "1/2", 51, 47],
      ["us-119-1-s-905", "us-senate", 119, "2025-10-08", "On the Cloture Motion", "Motion to Invoke Cloture: D. Made-up Nominee, of Indiana, to be Ambassador of the United States of America to Japan", "Cloture Motion Agreed to", "3/5", 60, 38],
      ["us-119-1-s-906", "us-senate", 119, "2025-10-09", "On the Nomination", "Confirmation: E. Made-up Nominee, of Indiana, to be United States District Judge for the Southern District of Indiana", "Nomination Confirmed", "1/2", 50, 46],
      ["us-118-1-s-907", "us-senate", 118, "2023-03-01", "On the Nomination", "Confirmation: F. Made-up Nominee, of Indiana, to be Ambassador of the United States of America to Ireland", "Nomination Confirmed", "1/2", 60, 30],
    ]);
    expect((await ambassadorVotes(119, tx)).map((v) => [v.id, v.result, v.yea, v.nay])).toEqual([
      ["us-119-2-s-900", "Nomination Rejected", 44, 54],
      ["us-119-1-s-901", "Nomination Confirmed", 54, 45],
      ["us-119-1-s-902", "Nomination Confirmed", 47, 43],
    ]);
    expect((await ambassadorVotes(118, tx)).map((v) => v.id)).toEqual(["us-118-1-s-907"]);
  }));

  test("include the envoys to an alliance or an international body in each wording the record uses, and leave out the trade representatives", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    await seedVotes(tx, [
      ["us-119-2-s-910", "us-senate", 119, "2026-06-23", "On the Nomination", "Confirmation: G. Made-up Nominee, of Indiana, to be U.S. Representative to the Organization for Security and Cooperation in Europe", "Nomination Confirmed", "1/2", 52, 46],
      ["us-119-1-s-911", "us-senate", 119, "2025-11-04", "On the Nomination", "Confirmation: H. Made-up Nominee, of Indiana, to be Deputy Representative of the U.S.A. to the United Nations and the Deputy Representative", "Nomination Confirmed", "1/2", 51, 45],
      ["us-119-1-s-912", "us-senate", 119, "2025-08-01", "On the Nomination", "Confirmation: I. Made-up Nominee, of Indiana, to be Permanent Representative of the United States of America to the Organization of American States", "Nomination Confirmed", "1/2", 53, 44],
      ["us-119-1-s-913", "us-senate", 119, "2025-06-10", "On the Nomination", "Confirmation: J. Made-up Nominee, of Indiana, to be Representative to the International Atomic Energy Agency", "Nomination Confirmed", "1/2", 55, 41],
      ["us-119-1-s-914", "us-senate", 119, "2025-04-01", "On the Nomination", "Confirmation: K. Made-up Nominee, of Indiana, to be United States Permanent Representative on the Council of the North Atlantic Treaty Organization", "Nomination Confirmed", "1/2", 52, 47],
      ["us-119-1-s-915", "us-senate", 119, "2025-03-05", "On the Nomination", "Confirmation: L. Made-up Nominee, of Indiana, to be United States Trade Representative", "Nomination Confirmed", "1/2", 56, 43],
      ["us-119-1-s-916", "us-senate", 119, "2025-03-06", "On the Nomination", "Confirmation: M. Made-up Nominee, of Indiana, to be a Deputy U.S. Trade Representative", "Nomination Confirmed", "1/2", 54, 44],
      ["us-119-1-s-917", "us-senate", 119, "2025-03-07", "On the Nomination", "Confirmation: N. Made-up Nominee, of Indiana, to be Deputy United States Trade Representative (Geneva Office)", "Nomination Confirmed", "1/2", 53, 45],
    ]);
    expect((await ambassadorVotes(119, tx)).map((v) => v.id)).toEqual(["us-119-2-s-910", "us-119-1-s-911", "us-119-1-s-912", "us-119-1-s-913", "us-119-1-s-914"]);
  }));
});

describe("the resolutions to block an arms sale", () => {
  test("are the joint resolutions of disapproval of a sale or export of defense articles in the Congress asked for, the newest filed first, each with its roll calls in the order they were held", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    await tx`insert into public_record.bill (id, body_id, session, identifier, title, introduced) values
      ('us-119-sjres-900', 'us-senate', '119', 'S.J.Res. 900', 'A joint resolution providing for congressional disapproval of the proposed foreign military sale to a made-up country of certain defense articles and services.', '2026-03-19'),
      ('us-119-hjres-902', 'us-house', '119', 'H.J.Res. 902', 'Providing for congressional disapproval of the proposed foreign military sale to another made-up country of certain defense articles and services.', '2026-07-02'),
      ('us-119-sjres-903', 'us-senate', '119', 'S.J.Res. 903', 'A joint resolution providing for congressional disapproval of the proposed export of certain defense articles to a made-up country.', '2025-03-27'),
      ('us-119-sjres-904', 'us-senate', '119', 'S.J.Res. 904', 'A joint resolution providing for congressional disapproval under chapter 8 of title 5, United States Code, of a made-up rule.', '2025-04-01'),
      ('us-119-hres-905', 'us-house', '119', 'H.Res. 905', 'Providing for consideration of the joint resolution (H.J. Res. 902) providing for congressional disapproval of the proposed foreign military sale to another made-up country of certain defense articles and services.', '2026-07-10'),
      ('us-118-sjres-906', 'us-senate', '118', 'S.J.Res. 906', 'A joint resolution providing for congressional disapproval of the proposed foreign military sale to a made-up country of certain defense articles and services.', '2023-05-01')`;
    await seedVotes(tx, [
      ["us-119-2-s-901", "us-senate", 119, "2026-04-15", "On the Motion to Discharge", "S.J.Res. 900", "Motion to Discharge Rejected", "1/2", 36, 63, "us-119-sjres-900"],
      ["us-119-2-s-899", "us-senate", 119, "2026-04-14", "On the Motion to Proceed", "S.J.Res. 900", "Motion to Proceed Rejected", "1/2", 40, 59, "us-119-sjres-900"],
    ]);
    const arms = await armsResolutions(119, tx);
    expect(arms.map((a) => [a.id, a.identifier, a.introduced])).toEqual([
      ["us-119-hjres-902", "H.J.Res. 902", "2026-07-02"],
      ["us-119-sjres-900", "S.J.Res. 900", "2026-03-19"],
      ["us-119-sjres-903", "S.J.Res. 903", "2025-03-27"],
    ]);
    expect(arms[0]!.votes).toEqual([]);
    expect(arms[1]!.votes).toEqual([
      { id: "us-119-2-s-899", chamber: "U.S. Senate", date: "2026-04-14", question: "On the Motion to Proceed", result: "Motion to Proceed Rejected", yea: 40, nay: 59 },
      { id: "us-119-2-s-901", chamber: "U.S. Senate", date: "2026-04-15", question: "On the Motion to Discharge", result: "Motion to Discharge Rejected", yea: 36, nay: 63 },
    ]);
  }));
});
