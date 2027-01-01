// How the front page chooses its lead and orders the rest: each item's importance step plus how recent it is, one card per
// event, and a lead only from the last three days. When nothing qualifies, no lead is returned and the docket leads.
import { describe, expect, test } from "vitest";
import { front, score, type ArticleItem, type FrontItem, type LawItem, type VoteItem } from "../lib/front.ts";
import { articleLabel } from "../lib/writers.ts";

const HOUR = 3_600_000;
const at = (iso: string, hours = 0) => new Date(new Date(iso).getTime() + hours * HOUR).toISOString();

const bill = { identifier: "H.R. 9000", title: "Made-up Records Release Act" };
const houseOverride: VoteItem = {
  kind: "vote", voteKind: "other", id: "us-119-2-h-500", billId: "us-119-hr-9000", step: 4, at: "2026-12-17T15:00:00.000Z", chamber: "U.S. House",
  question: "Passage, Objections of the President To The Contrary Notwithstanding", result: "Passed", yea: 415, nay: 5, override: true, bill,
};
const houseArticle: ArticleItem = {
  kind: "article", id: "us-119-2-h-500-wells", billId: "us-119-hr-9000", voteId: "us-119-2-h-500", step: 4, at: "2026-12-17T20:00:00.000Z",
  headline: "House votes 415 to 5 to override a made-up veto", summary: "The Senate votes later.", writer: "wells", editor: null,
};
const senateOverride: VoteItem = {
  kind: "vote", voteKind: "other", id: "us-119-2-s-600", billId: "us-119-hr-9000", step: 4, at: "2026-12-17T21:00:00.000Z", chamber: "U.S. Senate",
  question: "On Overriding the Veto", result: "Veto Overridden", yea: 98, nay: 1, override: true, bill,
};
const senateArticle: ArticleItem = {
  kind: "article", id: "us-119-2-s-600-wells", billId: "us-119-hr-9000", voteId: "us-119-2-s-600", step: 4, at: "2026-12-18T01:00:00.000Z",
  headline: "Made-up records bill becomes law as the Senate votes 98 to 1 to override", summary: "It is law without the President.",
  writer: "wells", editor: null,
};
const law: LawItem = { kind: "law", id: "us-119-hr-9000", billId: "us-119-hr-9000", step: 4, at: "2026-12-19T17:00:00.000Z", bill, lawNumber: "119-180" };
const passage = (id: string, when: string, extra: Partial<VoteItem> = {}): VoteItem => ({
  kind: "vote", voteKind: "passage", id, billId: `bill-of-${id}`, step: 3, at: when, chamber: "U.S. House", question: "On Passage", result: "Passed",
  yea: 300, nay: 100, override: false, bill: { identifier: `H.R. ${id.length}`, title: `Made-up bill of ${id}` }, ...extra,
});
const epstein: FrontItem[] = [houseOverride, houseArticle, senateOverride, senateArticle];

describe("the score", () => {
  test("is the importance step plus the time in days, so one step outweighs one day", () => {
    const t = "2026-12-17T15:00:00.000Z";
    expect(score(4, t) - score(3, t)).toBeCloseTo(1, 9);
    expect(score(3, at(t, 24)) - score(3, t)).toBeCloseTo(1, 9);
  });
});

describe("the lead", () => {
  test("is absent on a quiet day, when nothing is from the last three days, so the docket leads", () => {
    const page = front([...epstein, law, passage("us-119-2-h-700", "2026-12-21T18:00:00.000Z")], new Date("2027-01-01T18:00:00Z"));
    expect(page.lead).toBeNull();
  });

  test("leaves older events on the page below it", () => {
    const page = front([...epstein, law], new Date("2027-01-01T18:00:00Z"));
    expect(page.cards.map((c) => c.headline)).toContain(senateArticle.headline);
  });

  test("can come from the last three days, and not from a minute before that", () => {
    const vote = passage("us-119-2-h-701", "2026-12-20T12:00:00.000Z");
    expect(front([vote], new Date(at("2026-12-20T12:00:00.000Z", 71.98))).lead?.key).toBe("bill-of-us-119-2-h-701");
    expect(front([vote], new Date(at("2026-12-20T12:00:00.000Z", 72.02))).lead).toBeNull();
  });

  test("keeps a veto override over a passage vote up to a day newer, and gives way to one more than a day newer", () => {
    const t = "2026-12-17T15:00:00.000Z";
    const newer = passage("us-119-2-h-702", at(t, 23));
    expect(front([houseOverride, newer], new Date(at(t, 23.1))).lead?.key).toBe("us-119-hr-9000");
    const later = passage("us-119-2-h-703", at(t, 25));
    expect(front([houseOverride, later], new Date(at(t, 25.1))).lead?.key).toBe("bill-of-us-119-2-h-703");
  });

  test("can be a passage vote nobody has written about, led by the record", () => {
    const vote = passage("us-119-2-h-704", "2026-12-20T12:00:00.000Z");
    const lead = front([vote], new Date("2026-12-20T14:00:00Z")).lead;
    expect(lead?.href).toBe("/votes/us-119-2-h-704");
    expect(lead?.headline).toContain("Made-up bill of us-119-2-h-704");
    expect(lead?.summary).toContain("300 to 100");
    expect(lead?.byline).toBeNull();
    expect(lead?.kicker).toBe("Vote on passage");
  });

  test("is never an amendment, cloture or procedural vote, however new", () => {
    const cloture = passage("us-119-2-s-705", "2026-12-20T12:00:00.000Z", { step: 1, voteKind: "cloture", question: "On the Cloture Motion", chamber: "U.S. Senate" });
    const page = front([cloture], new Date("2026-12-20T13:00:00Z"));
    expect(page.lead).toBeNull();
    expect(page.cards).toHaveLength(1);
  });

  test("is never a roll call with no bill and no article about it", () => {
    const loose = passage("us-119-2-h-706", "2026-12-21T18:00:00.000Z", { billId: null, bill: null });
    expect(front([loose], new Date("2026-12-21T19:00:00Z")).lead).toBeNull();
  });

  test("still lists a roll call with no bill, in the record's words, saying the record names no bill for it", () => {
    const loose = passage("us-119-2-h-708", "2026-12-21T18:00:00.000Z", { billId: null, bill: null, yea: 331, nay: 0 });
    const [card] = front([loose], new Date("2027-01-01T18:00:00Z")).cards;
    expect(card.href).toBe("/votes/us-119-2-h-708");
    expect(card.headline).toBe("U.S. House votes 331 to 0: On Passage");
    expect(card.summary).toContain("The record names no bill for it.");
  });

  test("can be a roll call with no bill once an article is written about it", () => {
    const loose = passage("us-119-2-h-707", "2026-12-21T18:00:00.000Z", { billId: null, bill: null });
    const story: ArticleItem = { kind: "article", id: "us-119-2-h-707-bly", billId: null, voteId: "us-119-2-h-707", step: 3,
      at: "2026-12-21T20:00:00.000Z", headline: "A made-up motion passes", summary: "Made-up.", writer: "bly", editor: null };
    expect(front([loose, story], new Date("2026-12-21T21:00:00Z")).lead?.href).toBe("/articles/us-119-2-h-707-bly");
  });
});

describe("one card per event", () => {
  const page = front(epstein, new Date("2026-12-18T02:00:00Z"));

  test("puts both chambers' override votes and both articles about them on one card", () => {
    expect(page.lead?.key).toBe("us-119-hr-9000");
    expect(page.cards).toHaveLength(0);
  });

  test("is headed by the article about the latest state, the Senate vote that made it law", () => {
    expect(page.lead?.href).toBe("/articles/us-119-2-s-600-wells");
    expect(page.lead?.headline).toBe("Made-up records bill becomes law as the Senate votes 98 to 1 to override");
    expect(page.lead?.kicker).toBe("Veto override");
    expect(page.lead?.byline).toBe(articleLabel("wells", null));
  });

  test("links the earlier article and both roll calls under it, newest first", () => {
    expect(page.lead?.more.map((m) => m.href)).toEqual(["/votes/us-119-2-s-600", "/articles/us-119-2-h-500-wells", "/votes/us-119-2-h-500"]);
  });

  test("says Became law once the law is recorded, still headed by the article about the vote that made it law", () => {
    const later = front([...epstein, law], new Date("2026-12-19T18:00:00Z")).lead;
    expect(later?.kicker).toBe("Became law");
    expect(later?.href).toBe("/articles/us-119-2-s-600-wells");
    expect(later?.more.map((m) => m.href)).toContain("/bills/us-119-hr-9000");
  });

  test("is headed by the record when the law has no article: the bill's number and title", () => {
    const lead = front([law], new Date("2026-12-19T18:00:00Z")).lead;
    expect(lead?.href).toBe("/bills/us-119-hr-9000");
    expect(lead?.headline).toBe("H.R. 9000: Made-up Records Release Act");
    expect(lead?.kicker).toBe("Became law");
  });
});

describe("links under a card", () => {
  const many = Array.from({ length: 6 }, (_, i) => passage(`us-119-2-h-80${i}`, at("2026-12-20T12:00:00.000Z", i), { billId: "us-119-hr-1" }));

  test("number at most four under the lead", () => {
    expect(front(many, new Date("2026-12-20T20:00:00Z")).lead?.more).toHaveLength(4);
  });

  test("number at most two under a card below it", () => {
    const newerLead = passage("us-119-2-h-900", "2026-12-20T19:00:00.000Z", { step: 4 });
    const page = front([...many, newerLead], new Date("2026-12-20T20:00:00Z"));
    expect(page.lead?.key).toBe("bill-of-us-119-2-h-900");
    expect(page.cards[0].more).toHaveLength(2);
  });

  test("are left off the text lines", () => {
    const votes = Array.from({ length: 8 }, (_, i) => passage(`us-119-2-h-6${i}`, at("2026-12-10T12:00:00.000Z", i)));
    const page = front(votes, new Date("2027-01-01T18:00:00Z"));
    expect(page.cards).toHaveLength(3);
    expect(page.lines).toHaveLength(5);
    expect(page.lines.every((l) => l.more.length === 0)).toBe(true);
  });
});

describe("the order below the lead", () => {
  test("is by score: importance first, then how recent", () => {
    const old = passage("us-119-2-h-950", "2026-12-10T12:00:00.000Z", { step: 4 });
    const recent = passage("us-119-2-h-951", "2026-12-11T12:00:00.000Z", { step: 2 });
    const page = front([recent, old], new Date("2027-01-01T18:00:00Z"));
    expect(page.cards.map((c) => c.key)).toEqual(["bill-of-us-119-2-h-950", "bill-of-us-119-2-h-951"]);
  });
});

describe("events that tie", () => {
  const signed = (n: number): LawItem => ({
    kind: "law", id: `us-119-hr-${n}`, billId: `us-119-hr-${n}`, step: 4, at: "2026-12-30T05:00:00.000Z",
    bill: { identifier: `H.R. ${n}`, title: `Made-up act ${n}` }, lawNumber: null,
  });
  const laws = [signed(4382), signed(1008), signed(675)];

  test("come out in the same order whatever order the record gives them, so the lead holds still between visits", () => {
    const now = new Date("2027-01-01T18:00:00Z");
    const keys = (items: FrontItem[]) => { const page = front(items, now); return [page.lead?.key, ...page.cards.map((c) => c.key)]; };
    expect(keys([...laws].reverse())).toEqual(keys(laws));
    expect(keys(laws)).toEqual(["us-119-hr-1008", "us-119-hr-4382", "us-119-hr-675"]);
  });
});
