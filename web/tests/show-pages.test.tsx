// A show's page, built from its Dec. 25 show board: the board's own words, the rundown and episodes from the record, and
// a signature segment drawn from the record where the record holds it. Nothing in [brackets], simulated or sampled.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ShowPageView, type Signature } from "../components/ShowPageView.tsx";
import type { Justice } from "../lib/db/courts.ts";
import type { Episode, RollCall, Segment } from "../lib/db/onair.ts";
import type { Show } from "../lib/db/record.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";
import { CHANNEL, SHOW_PAGES } from "../lib/shows.ts";
import { AUTHORITIES, PLACES } from "../lib/war-monitor.ts";

const IDS = ["yea-or-nay", "the-whip-count", "faithfully-executed", "so-ordered", "the-several-states", "among-nations", "in-congress-assembled"];
const LINEUP: Show[] = IDS.map((id) => ({ id, name: `Show ${id}`, covers: `What ${id} covers`, published: false }));
const RUNDOWN: Segment[] = [{ name: "The Opening", minutes: 4, about: "Where it starts." }, { name: "The Close", minutes: 3, about: "Where it ends." }];
const DIVISION: RollCall[] = [
  { id: "us-88-h-v128", date: "1964-02-10", yea: 290, nay: 130 }, { id: "us-88-s-v302", date: "1964-06-10", yea: 71, nay: 29 },
  { id: "us-88-s-v409", date: "1964-06-19", yea: 73, nay: 27 }, { id: "us-88-h-v182", date: "1964-07-02", yea: 289, nay: 126 },
];
/** Nine made-up justices, the Chief first, then by seniority, as bench() gives them. */
const BENCH: Justice[] = ["Ada Chief", "Ben One", "Cy Two", "Di Three", "Ed Four", "Flo Five", "Gus Six", "Hal Seven", "Ivy Eight"].map((name, i) => ({
  personId: `j-${i}`, name, office: i === 0 ? "Chief Justice" : "Associate Justice", since: null, appointedBy: null,
}));
const EPISODES: Episode[] = [
  { id: "ep-2", title: "The newer episode", dek: "What it covers", segment: null, published: "2026-12-18", url: null, youtubeId: "abc123XYZ_-", edition: "senate", sources: 3 },
  { id: "ep-1", title: "The older episode", dek: null, segment: null, published: "2026-12-10", url: "https://example.org/ep-1", youtubeId: null, edition: "house", sources: 1 },
];

const signatureFor = (id: string): Signature =>
  id === "among-nations" ? { kind: "war-monitor" } : id === "in-congress-assembled" ? { kind: "division", votes: DIVISION }
    : id === "so-ordered" ? { kind: "bench", justices: BENCH } : { kind: "link" };
const page = (id: string, over: Partial<Parameters<typeof ShowPageView>[0]> = {}) => renderToStaticMarkup(
  <ShowPageView show={LINEUP.find((s) => s.id === id)!} lineup={LINEUP} rundown={RUNDOWN} episodes={[]} signature={signatureFor(id)} {...over} />);
const goesSomewhere = (href: string) => isBuilt(href) || plannedPage(href) !== null;

describe("the show boards' words", () => {
  test("cover exactly the seven shows of the lineup", () => {
    expect(Object.keys(SHOW_PAGES).sort()).toEqual([...IDS].sort());
  });

  test.each(IDS)("%s: every link a reader is sent to opens a page", (id) => {
    const copy = SHOW_PAGES[id]!;
    for (const link of [...copy.deeper, copy.signature.link]) expect(goesSomewhere(link.href), link.href).toBe(true);
  });
});

describe("a show's page", () => {
  test.each(IDS)("%s: shows its board's kicker, tagline and founding text, its rundown, and its place on YouTube", (id) => {
    const copy = SHOW_PAGES[id]!;
    const html = page(id);
    for (const words of [copy.kicker, copy.tagline, copy.founding.cite, copy.founding.text]) expect(html).toContain(renderToStaticMarkup(<>{words}</>));
    expect(html).toContain("The Opening");
    expect(html).toContain("4 min");
    expect(html).toContain(`href="${copy.playlist ?? CHANNEL}"`);
  });

  test("offers to watch live here, and promises nothing on demand until episodes play on the site", () => {
    const html = page("yea-or-nay", { episodes: EPISODES });
    expect(html).toContain('<a href="/live">Watch live, here</a>');
    expect(html).not.toMatch(/on demand/i);
  });

  test.each(IDS)("%s: holds no placeholder, simulation, sample or time slot", (id) => {
    const html = page(id, { episodes: EPISODES });
    expect(html).not.toContain("[");
    expect(html).not.toMatch(/SIMULATION|SAMPLE/i);
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/\b\d{1,2}(:\d\d)?\s?(AM|PM)\b|\bnoon\b/i);
  });

  test.each(IDS)("%s: its section menu lands on sections the page has", (id) => {
    const html = page(id);
    const anchors = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(anchors.length).toBeGreaterThanOrEqual(5);
    for (const anchor of anchors) expect(html).toContain(`id="${anchor}"`);
  });

  test("with nothing published says so, and that the show is in development", () => {
    const html = page("so-ordered");
    expect(html).toContain("No episode of Show so-ordered is published yet.");
    expect(html).toContain("In development · coming soon");
  });

  test("offers to watch the latest only when there is one", () => {
    expect(page("so-ordered")).not.toContain("Watch the latest");
    expect(page("yea-or-nay", { episodes: EPISODES })).toContain("Watch the latest");
  });

  test("leads with the newest episode it is given, with its edition, its sources and a YouTube link", () => {
    const html = page("yea-or-nay", { show: { ...LINEUP[0]!, published: true }, episodes: EPISODES });
    expect(html.indexOf("The newer episode")).toBeLessThan(html.indexOf("The older episode"));
    expect(html).toContain("Senate edition");
    expect(html).toContain("Sources: 3 documents");
    expect(html).toContain("Sources: 1 document<");
    expect(html).toContain('href="https://www.youtube.com/watch?v=abc123XYZ_-"');
    expect(html).toContain('href="https://example.org/ep-1"');
    expect(html.split("In development · coming soon").length - 1).toBe(6);
  });
});

/** Twenty episodes on YouTube, newest first: number 20 is the latest. */
const MANY: Episode[] = Array.from({ length: 20 }, (_, i) => {
  const n = 20 - i;
  return { id: `ep-${n}`, title: `Episode number ${n}`, dek: null, segment: null, published: `2026-11-${String(n).padStart(2, "0")}`, url: null, youtubeId: `vid${String(n).padStart(8, "0")}`, edition: "house", sources: 2 };
});
/** The Episodes section of a show page, without the latest episode above it or the signature segment below. */
const episodeList = (html: string) => html.slice(html.indexOf('id="episodes"'), html.indexOf('aria-labelledby="signature-h"'));
/** What a card draws on its thumbnail: everything from the thumbnail panel to the line under it. */
const thumbnailOf = (card: string) => {
  const [start, end] = [card.search(/class="[^"]*_thumb_/), card.search(/class="[^"]*_meta_/)];
  expect(start, "the card has a thumbnail panel").toBeGreaterThan(-1);
  expect(end, "the card has a line under its thumbnail").toBeGreaterThan(start);
  return card.slice(start, end);
};

const PLAYLIST = "https://www.youtube.com/playlist?list=PLN4MhgQ1au6c";
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const linksTo = (html: string, href: string) => html.split(`href="${href}"`).length - 1;

describe("a show page's YouTube links", () => {
  test("open Yea or Nay's own playlist: the button at the top, More episodes and Where to watch", () => {
    const html = page("yea-or-nay", { episodes: MANY });
    expect(linksTo(html, PLAYLIST)).toBe(3);
    expect(linksTo(html, CHANNEL)).toBe(0);
  });

  test("open Among Nations' own playlist on its page", () => {
    expect(SHOW_PAGES["among-nations"]!.playlist).toBe("https://www.youtube.com/playlist?list=PLMp5a1yStxx4");
  });

  test("open the channel on a show with no playlist yet", () => {
    const html = page("the-whip-count", { episodes: MANY });
    expect(linksTo(html, CHANNEL)).toBe(3);
    expect(html).not.toContain("youtube.com/playlist");
  });
});

describe("a show page's episode cards", () => {
  test("list at most twelve episodes after the latest, and send the rest to YouTube", () => {
    const list = episodeList(page("yea-or-nay", { episodes: MANY }));
    expect(list.split("<article").length - 1).toBe(12);
    expect(list).not.toContain(">Episode number 20<");
    for (const n of [19, 8]) expect(list).toContain(`>Episode number ${n}<`);
    expect(list).not.toContain(">Episode number 7<");
    expect(list).toMatch(new RegExp(`<a href="${escaped(PLAYLIST)}"[^>]*>More episodes on YouTube</a>`));
    expect(episodeList(page("yea-or-nay", { episodes: MANY.slice(0, 13) }))).not.toContain("More episodes on YouTube");
  });

  test("with only the latest published, say the latest is the only one so far", () => {
    const list = episodeList(page("yea-or-nay", { episodes: MANY.slice(0, 1) }));
    expect(list).not.toContain("<article");
    expect(list).toContain("The latest episode is the only one so far.");
  });

  test("are each the episode's YouTube thumbnail, with its title, Like and Comment laid over it", () => {
    const html = page("yea-or-nay", { episodes: MANY.slice(0, 2) });
    const cards = html.split("<article").slice(1);
    expect(cards, "the latest is on the studio's screen, not a card").toHaveLength(1);
    for (const [card, n] of [[cards[0]!, "19"]] as const) {
      const id = `vid000000${n}`, watch = `https://www.youtube.com/watch?v=${id}`;
      const thumbnail = thumbnailOf(card);
      expect(thumbnail).toContain(`src="https://i.ytimg.com/vi/${id}/hqdefault.jpg"`);
      expect(thumbnail).toContain(`https://i.ytimg.com/vi/${id}/maxresdefault.jpg 1280w`);
      expect(thumbnail).toMatch(/<img [^>]*referrerPolicy="no-referrer"/);
      expect(thumbnail).toContain(`>Episode number ${n}<`);
      expect(thumbnail).toMatch(new RegExp(`<a href="${watch.replace(/[?.]/g, "\\$&")}"[^>]*aria-label="Like this episode on YouTube"`));
      expect(thumbnail).toMatch(new RegExp(`<a href="${watch.replace(/[?.]/g, "\\$&")}"[^>]*aria-label="Comment on this episode on YouTube"`));
    }
  });

  test("draw the show's own panel for an episode with no YouTube video: its title, no picture, no Like or Comment", () => {
    const card = page("yea-or-nay", { episodes: EPISODES }).split("<article").slice(1).find((c) => c.includes(">The older episode<"))!;
    const panel = thumbnailOf(card);
    expect(panel).toContain(">The older episode<");
    expect(panel).not.toContain("<img");
    expect(card).not.toContain("i.ytimg.com");
    expect(card).not.toMatch(/Like this episode|Comment on this episode/);
    expect(card).toContain('href="https://example.org/ep-1"');
  });
});

describe("a signature segment from the record", () => {
  test("Among Nations' War Monitor lists the station's eight places and leads to it", () => {
    const html = page("among-nations");
    for (const p of PLACES) {
      expect(html).toContain(p.code);
      expect(html).toContain(renderToStaticMarkup(<>{p.name}</>));
    }
    expect(html).toContain('href="/world/war-monitor"');
  });

  test("Among Nations says what each authority its places cite means, as the station does", () => {
    const html = page("among-nations");
    for (const a of new Set(PLACES.map((p) => p.authority))) expect(html).toContain(renderToStaticMarkup(<>{AUTHORITIES[a].note}</>));
  });

  test("In Congress Assembled's Division lists the four 1964 roll calls with their counts, each linked", () => {
    const html = page("in-congress-assembled");
    for (const v of DIVISION) {
      expect(html).toContain(`href="/votes/${v.id}"`);
      expect(html).toContain(`Yea ${v.yea}`);
      expect(html).toContain(`Nay ${v.nay}`);
    }
    expect(html).toContain("House passes H.R. 7152");
  });

  test("In Congress Assembled's Division leaves out a roll call the record does not hold", () => {
    const html = page("in-congress-assembled", { signature: { kind: "division", votes: DIVISION.filter((v) => v.id !== "us-88-s-v409") } });
    expect(html).not.toContain("us-88-s-v409");
    expect(html).not.toContain("Senate passes the bill");
  });

  test("In Congress Assembled's Division lists its roll calls newest first, as the record gives them", () => {
    const html = page("in-congress-assembled", { signature: { kind: "division", votes: [...DIVISION].reverse() } });
    const labels = ["House passes H.R. 7152", "Senate invokes cloture", "Senate passes the bill, amended", "House agrees to the Senate version"];
    expect(labels.sort((a, b) => html.indexOf(a) - html.indexOf(b)))
      .toEqual(["House agrees to the Senate version", "Senate passes the bill, amended", "Senate invokes cloture", "House passes H.R. 7152"]);
  });

  test("So Ordered's Bench seats the justices as the Court sits, each linked to their page", () => {
    const html = page("so-ordered");
    const order = BENCH.map((j) => j.name).sort((a, b) => html.indexOf(a) - html.indexOf(b));
    expect(order).toEqual(["Hal Seven", "Flo Five", "Di Three", "Ben One", "Ada Chief", "Cy Two", "Ed Four", "Gus Six", "Ivy Eight"]);
    expect(html).toContain('href="/courts/justices/j-0"');
  });

  test.each(["yea-or-nay", "the-whip-count", "faithfully-executed", "the-several-states"])("%s: names its segment and links to where it is built", (id) => {
    const copy = SHOW_PAGES[id]!;
    const html = page(id);
    expect(html).toContain(renderToStaticMarkup(<>{copy.signature.name}</>));
    expect(html).toContain(`href="${copy.signature.link.href}"`);
  });
});
