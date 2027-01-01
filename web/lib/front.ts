// How the front page chooses its lead and orders the rest. Each item's importance step comes from editorial.importance; this
// adds how recent it is, groups items into one card per event (and the laws of a signing day into one), and picks what heads
// each card. It reads no database and
// no clock of its own, so a test can set both.
import type { ArticleEntry } from "./db/article.ts";
import type { Chamber } from "./db/home.ts";
import { easternToday } from "./dates.ts";
import { ordinal } from "./bill.ts";
import { chamberShort, daysUntil, nextGavel, statusLine } from "./floor.ts";
import { articleLabel } from "./writers.ts";

const HOUR = 3_600_000;
/** How long an event can lead: three days carries a Thursday vote through the weekend. */
const WINDOW = 72 * HOUR;
/** How fast a newer event catches up: one step of importance is worth one day. */
const DECAY = 24 * HOUR;
/** The lowest step that can lead; amendments, cloture and motions are listed but never lead. */
const LEADS_FROM = 2;
const LEAD_LINKS = 4, CARD_LINKS = 2, CARDS = 3, LINES = 6;

export type BillName = { identifier: string; title: string | null };
export type VoteKind = "passage" | "nomination" | "cloture" | "amendment" | "other";
type Base = {
  id: string;
  /** the bill the item is about, which makes it part of that bill's event; null for a roll call on no bill */
  billId: string | null;
  /** its importance step from editorial.importance, 1 to 4 */
  step: number;
  /** the moment it happened, as an ISO instant */
  at: string;
};
export type VoteItem = Base & {
  kind: "vote"; chamber: string; question: string | null; result: string | null; yea: number | null; nay: number | null;
  override: boolean; voteKind: VoteKind; bill: BillName | null;
};
export type LawItem = Base & { kind: "law"; bill: BillName; lawNumber: string | null };
export type ArticleItem = Base & { kind: "article"; voteId: string } & Pick<ArticleEntry, "headline" | "summary" | "writer" | "editor">;
export type FrontItem = VoteItem | LawItem | ArticleItem;

export type FrontLink = { href: string; label: string };
export type FrontCard = {
  /** the event: its bill, the roll call when it is on no bill, or laws:<date> for a signing day */
  key: string;
  /** the page the headline opens; null for a signing day, whose laws no one page holds */
  href: string | null;
  kicker: string; headline: string; summary: string; byline: string | null; at: string; more: FrontLink[];
  /** the links folded under a disclosure, for a signing day's bills past the first few; null on every other card */
  fold: { label: string; links: FrontLink[] } | null;
};
export type FrontPage = { lead: FrontCard | null; cards: FrontCard[]; lines: FrontCard[] };

const EASTERN_DAY = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

const KICKER: Record<VoteKind, string> = {
  passage: "Vote on passage", nomination: "Nomination", cloture: "Cloture vote", amendment: "Amendment vote", other: "Roll call",
};

/** @return [number] an item's score: its step plus its moment in days, so one step outweighs one day */
export function score(step: number, at: string): number {
  return step + Date.parse(at) / DECAY;
}

const eventKey = (item: FrontItem) => item.billId ?? (item.kind === "article" ? item.voteId : item.id);
const newestFirst = (a: FrontItem, b: FrontItem) => Date.parse(b.at) - Date.parse(a.at);
const tally = (v: VoteItem) => (v.yea === null || v.nay === null ? "" : `${v.yea} to ${v.nay}`);
const billName = (b: BillName) => (b.title ? `${b.identifier}: ${b.title}` : b.identifier);

/** @return [string] a roll call's headline in the record's words: its bill, or what the chamber voted on */
function voteHeadline(v: VoteItem): string {
  if (v.bill) return billName(v.bill);
  const count = tally(v);
  return `${v.chamber}${count ? ` votes ${count}` : ""}: ${v.question ?? "a roll call"}`;
}

/** @return [string] a roll call's summary: the chamber, the question and result in the source's words, and the count */
function voteSummary(v: VoteItem): string {
  const count = tally(v);
  const said = `${v.chamber}, ${v.question ?? "a roll call"}${v.result ? `: ${v.result}` : ""}${count ? `, ${count}` : ""}.`;
  return v.bill ? said : `${said} The record names no bill for it.`;
}

/** @return [FrontLink] the link to an item under a card that another item heads */
function link(item: FrontItem): FrontLink {
  if (item.kind === "article") return { href: `/articles/${item.id}`, label: item.headline };
  if (item.kind === "law") return { href: `/bills/${item.id}`, label: `The bill, ${item.bill.identifier}` };
  const count = tally(item);
  return { href: `/votes/${item.id}`, label: `${item.chamber} roll call${count ? `, ${count}` : ""}` };
}

/** An event's items, best item and score; day holds a signing day's laws, in number order, and is null for any other event. */
type Event = { key: string; items: FrontItem[]; best: FrontItem; score: number; day: LawItem[] | null };

/** @return [Event[]] the items gathered into one event per bill, or per roll call on no bill, each with its best-scoring item */
function events(items: FrontItem[]): Event[] {
  const groups = new Map<string, FrontItem[]>();
  for (const item of items) groups.set(eventKey(item), [...(groups.get(eventKey(item)) ?? []), item]);
  return [...groups].map(([key, group]) => {
    const sorted = [...group].sort(newestFirst);
    const best = sorted.reduce((a, b) => (score(b.step, b.at) > score(a.step, a.at) ? b : a));
    return { key, items: sorted, best, score: score(best.step, best.at), day: null };
  });
}

const lawOf = (event: Event) => event.items.find((i): i is LawItem => i.kind === "law");
const byNumber = (a: LawItem, b: LawItem) => a.id.localeCompare(b.id, "en", { numeric: true });

// A day the President signs a hundred bills would otherwise fill every slot with laws from that one day, tied.
/**
 * @return [Event[]] the events, with the laws of any day on which more than one bill became law gathered into one event. A
 *   law with an article about it keeps its own event, headed by the article.
 */
function signingDays(all: Event[]): Event[] {
  const days = new Map<string, Event[]>();
  for (const event of all) {
    const law = lawOf(event);
    if (!law || event.items.some((i) => i.kind === "article")) continue;
    const date = easternToday(new Date(law.at));
    days.set(date, [...(days.get(date) ?? []), event]);
  }
  const gathered = [...days].filter(([, group]) => group.length > 1);
  const folded = new Set(gathered.flatMap(([, group]) => group));
  return [
    ...all.filter((e) => !folded.has(e)),
    ...gathered.map(([date, group]): Event => {
      const top = group.reduce((a, b) => (b.score > a.score ? b : a));
      return { key: `laws:${date}`, items: group.flatMap((e) => e.items).sort(newestFirst), best: top.best, score: top.score,
        day: group.map((e) => lawOf(e)!).sort(byNumber) };
    }),
  ];
}

/**
 * The card for a signing day: how many bills became law, the first three named, and every bill linked.
 * @param shown [number] how many bills to link in view; the rest are folded
 */
function dayCard(key: string, laws: LawItem[], shown: number): FrontCard {
  const ids = laws.map((l) => l.bill.identifier);
  const named = ids.length > 3 ? `${ids.slice(0, 3).join(", ")} and ${ids.length - 3} more` : `${ids.slice(0, -1).join(", ")} and ${ids.at(-1)}`;
  const links = laws.map((l) => ({ href: `/bills/${l.id}`, label: billName(l.bill) }));
  const at = laws[0].at;
  return {
    key, href: null, kicker: "Became law", headline: `${laws.length} bills became law on ${EASTERN_DAY.format(new Date(at))}`,
    summary: `${named}.`, byline: null, at, more: links.slice(0, shown),
    fold: links.length > shown ? { label: `All ${laws.length} bills`, links: links.slice(shown) } : null,
  };
}

/**
 * The card for an event. The article about its latest roll call heads it; without one, the record's latest state does (a new
 * law, or the roll call). The kicker says the latest state.
 * @param links [number] how many of the event's other items to link under it
 */
function card(event: Event, links: number): FrontCard {
  if (event.day) return dayCard(event.key, event.day, links);
  const votes = event.items.filter((i): i is VoteItem => i.kind === "vote");
  const articles = event.items.filter((i): i is ArticleItem => i.kind === "article");
  const law = event.items.find((i): i is LawItem => i.kind === "law");
  const latestVote = votes[0];
  const head: FrontItem = (latestVote ? articles.find((a) => a.voteId === latestVote.id) : articles[0])
    ?? event.items.find((i) => i.kind !== "article")!;
  const kicker = law ? "Became law" : latestVote?.override ? "Veto override" : latestVote ? KICKER[latestVote.voteKind] : "Article";
  const more = event.items.filter((i) => i !== head).slice(0, links).map(link);
  const at = event.items[0].at;
  if (head.kind === "article") {
    return { key: event.key, href: `/articles/${head.id}`, kicker, headline: head.headline, summary: head.summary,
      byline: articleLabel(head.writer, head.editor), at, more, fold: null };
  }
  if (head.kind === "law") {
    const summary = head.lawNumber ? `Public Law ${head.lawNumber}.` : "Became law. Its public law number is not published yet.";
    return { key: event.key, href: `/bills/${head.id}`, kicker, headline: billName(head.bill), summary, byline: null, at, more, fold: null };
  }
  return { key: event.key, href: `/votes/${head.id}`, kicker, headline: voteHeadline(head), summary: voteSummary(head), byline: null, at, more, fold: null };
}

/** @return [boolean] whether an event may lead: its best item is new enough and important enough, and it has a bill or an article */
function mayLead(event: Event, now: Date): boolean {
  const recent = now.getTime() - Date.parse(event.best.at) <= WINDOW;
  const named = event.items.some((i) => i.billId !== null || i.kind === "article");
  return recent && event.best.step >= LEADS_FROM && named;
}

/**
 * @param items [FrontItem[]] what editorial.importance scores from the last 30 days, in any order
 * @param now [Date] the moment the page is drawn for
 * @return [FrontPage] the lead, or null when nothing from the last three days may lead (the docket leads then), the next
 *   three events as cards, and the rest as text lines, all by score
 */
export function front(items: FrontItem[], now: Date): FrontPage {
  // Events that tie fall back to their key, so the order is the same on every visit.
  const ranked = signingDays(events(items)).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const leader = ranked.find((e) => mayLead(e, now)) ?? null;
  const rest = ranked.filter((e) => e !== leader);
  return {
    lead: leader && card(leader, LEAD_LINKS),
    cards: rest.slice(0, CARDS).map((e) => card(e, CARD_LINKS)),
    lines: rest.slice(CARDS, CARDS + LINES).map((e) => card(e, 0)),
  };
}

const WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" });
const MONTH_DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

/**
 * The lead on a quiet day, when the docket leads.
 * @param next [{ number, startDate } | null] the next Congress, or null when the record has none
 * @param lastVote [string | null] the day of the latest roll call, YYYY-MM-DD
 * @return [{ headline, summary }] the next Congress when it begins within the week, otherwise the next chamber due back; then
 *   each chamber's status in the floor page's words and the day of the last roll calls
 */
export function quietLead(chambers: Chamber[], next: { number: number; startDate: string } | null, lastVote: string | null, now: Date): { headline: string; summary: string } {
  const today = easternToday(now);
  const gavel = nextGavel(chambers, now);
  const sitting = chambers.find((c) => c.inSession);
  let headline = "Neither chamber has published when it returns";
  if (next && next.startDate >= today && daysUntil(next.startDate, today) < 7) {
    const away = daysUntil(next.startDate, today);
    const when = away === 0 ? "today" : away === 1 ? "tomorrow" : WEEKDAY.format(new Date(`${next.startDate}T00:00:00Z`));
    headline = `The ${ordinal(next.number)} Congress begins ${when}`;
  } else if (gavel) {
    headline = `The ${chamberShort(gavel.name)} returns ${gavel.when}`;
  } else if (sitting) {
    headline = `The ${chamberShort(sitting.name)} is in session`;
  }
  const status = chambers.map((c) => `${c.name}: ${statusLine(c, now)}`).join(" ");
  const last = lastVote ? ` The last roll calls were on ${MONTH_DAY.format(new Date(`${lastVote}T00:00:00Z`))}.` : "";
  return { headline, summary: `${status}${last}` };
}
