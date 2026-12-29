// The War Monitor: where the United States used force in 2025, as the White House reported it to Congress, the law's
// deadlines, Congress's record on the war power, and the roll calls on the war-powers resolutions.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { WarMonitorView } from "../components/WarMonitorView.tsx";
import type { VoteEntry } from "../lib/db/home.ts";
import type { TopicPage } from "../lib/db/topic.ts";
import { HEADER_LINKS, HEADER_NAV } from "../lib/nav.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";
import { AUTHORITIES, byAuthority, PLACES, REPORT, SOURCES, turnTo } from "../lib/war-monitor.ts";

const AS_OF = Date.parse("2026-12-28T20:14:00Z");
const vote: VoteEntry = {
  id: "us-119-2-h-900", chamber: "House", date: "2026-12-10", question: "On Agreeing to the Resolution", result: "Failed",
  yea: 200, nay: 220, notVoting: 12, bill: { id: "us-119-hconres-900", identifier: "H.Con.Res. 900", title: "A made-up war powers resolution" },
  url: "https://example.org/roll900.xml", sourceId: "house-clerk-votes",
};

describe("the report's eight places", () => {
  test("are the report's, in the order its opening sentence names them", () => {
    expect(PLACES.map((p) => p.name)).toEqual(["Iran", "Iraq", "Nigeria", "Somalia", "Syria", "Yemen", "the Caribbean Sea", "the Eastern Pacific Ocean"]);
    expect(REPORT.opening).toContain("Iran, Iraq, Nigeria, Somalia, Syria, Yemen, the Caribbean Sea, and the Eastern Pacific Ocean");
  });

  test("each rests on the authority the report's section on it cites", () => {
    expect(Object.fromEntries(PLACES.map((p) => [p.id, p.authority]))).toEqual({
      iran: "article-ii", iraq: "aumf-2001", nigeria: "aumf-2001", somalia: "no-change", syria: "aumf-2001", yemen: "article-ii",
      "caribbean-sea": "article-ii", "eastern-pacific": "article-ii",
    });
  });

  test("count four on Article II, three on the 2001 AUMF and one with no change", () => {
    expect(byAuthority()).toEqual([["article-ii", 4], ["aumf-2001", 3], ["no-change", 1]]);
    expect(Object.keys(AUTHORITIES)).toEqual(["article-ii", "aumf-2001", "no-change"]);
  });

  test("each quotes the report and names the page its words are on", () => {
    for (const p of PLACES) {
      expect(p.quote.length).toBeGreaterThan(8);
      expect([1, 2, 3]).toContain(p.page);
    }
    expect(PLACES.find((p) => p.id === "nigeria")!.quote).toContain("The Government of Nigeria consented to this operation.");
    expect(PLACES.find((p) => p.id === "somalia")!.quote).toBe("No change.");
    expect(REPORT.url).toBe("https://www.whitehouse.gov/wp-content/uploads/2026/02/Use-of-Military-Force-and-Related-National-Security-Operations.pdf");
  });
});

describe("the War Monitor page", () => {
  const page = renderToStaticMarkup(<WarMonitorView votes={null} now={[]} asOf={AS_OF} />);

  test("shows each place with its authority, and the report's opening sentence beside the count", () => {
    for (const p of PLACES) expect(page).toContain(p.name);
    for (const a of Object.values(AUTHORITIES)) expect(page).toContain(a.label);
    expect(page).toContain(REPORT.opening);
    expect(page).toContain(`href="${REPORT.url}"`);
  });

  test("prints no coordinates and no simulated event", () => {
    expect(page).not.toContain("°");
    expect(page).not.toMatch(/SIMULAT/i);
    expect(page).not.toContain("LINK NOMINAL");
    expect(page).not.toContain("SAMPLE");
  });

  test("states the law's three deadlines", () => {
    expect(page).toContain("48 hours");
    expect(page).toContain("60 days");
    expect(page).toContain("30 more days");
    expect(page).toContain("50 U.S.C. 1543");
  });

  test("gives each date of Congress's record as its source gives it", () => {
    expect(page).toContain("June 4, 1942");
    expect(page).toContain("November 1973");
    expect(page).toContain("Sept. 18, 2001");
    expect(page).toContain("Dec. 18, 2025");
    expect(page).not.toContain("June 5, 1942");
  });

  test("says the repeal was the first since 1971 only in Roll Call's words, beside its link", () => {
    expect(page).toContain("Roll Call: “It’s the first time Congress has clawed back a war authorization since the 1971 repeal of the Gulf of Tonkin resolution.”");
    expect(page).not.toContain("first repeal since 1971");
  });

  test("links every source it rests on", () => {
    for (const s of SOURCES) expect(page).toContain(`href="${s.url.replace(/&/g, "&amp;")}"`);
  });

  test("says no bills are followed here yet until the war-powers topic is open", () => {
    expect(page).toContain("No bills are followed here yet.");
  });

  test("shows the roll calls it is given, each linking to its page with the source's result", () => {
    const withVotes = renderToStaticMarkup(<WarMonitorView votes={[vote]} now={[]} asOf={AS_OF} />);
    expect(withVotes).toContain('href="/votes/us-119-2-h-900"');
    expect(withVotes).toContain("Failed");
    expect(withVotes).not.toContain("No bills are followed here yet.");
  });
});

describe("the globe", () => {
  test("turns the shortest way to each place, never more than half a turn, and ends facing it", () => {
    for (const from of PLACES) {
      for (const to of PLACES) {
        const start = -from.globe.lon;
        const end = turnTo(start, to.globe.lon);
        expect(Math.abs(end - start)).toBeLessThanOrEqual(180);
        const off = (((end + to.globe.lon) % 360) + 360) % 360;
        expect(Math.min(off, 360 - off)).toBeCloseTo(0, 6);
      }
    }
  });

  test("announces the place to a screen reader only when the reader moves the globe, not at every turn of the tour", () => {
    const html = renderToStaticMarkup(<WarMonitorView votes={null} now={[]} asOf={AS_OF} />);
    expect(html).toMatch(/<span aria-live="off" class="[^"]*position[^"]*">HS-01 · Iran · 1 of 8</);
  });

  test("keeps still under reduced motion", () => {
    expect(globeCss()).toMatch(/@media \(prefers-reduced-motion: reduce\)[^}]*\{[^}]*animation: none/);
  });

  test("keeps its spinning rings inside its own square, so a phone page never scrolls sideways", () => {
    expect(rule(globeCss(), ".stage")).toMatch(/overflow: hidden/);
  });

  test("sits between the list and the place on the desk, three columns side by side, on a wide screen", () => {
    const station = rule(globeCss(), ".station");
    expect(station).toMatch(/display: grid/);
    expect(station.match(/minmax\(/g)).toHaveLength(3);
  });

  test("on a phone, comes first, then the place on the desk, then the list", () => {
    const phone = globeCss().split("@media (max-width: 700px)")[1];
    expect(rule(phone, ".globeArea")).toMatch(/order: -2/);
    expect(rule(phone, ".desk")).toMatch(/order: -1/);
    const html = renderToStaticMarkup(<WarMonitorView votes={null} now={[]} asOf={AS_OF} />);
    expect(html).toMatch(/<section aria-labelledby="wm-desk" class="[^"]*desk/);
  });
});

function globeCss(): string {
  return readFileSync(fileURLToPath(new URL("../components/WarGlobe.module.css", import.meta.url)), "utf8");
}

/** The declarations of the first rule in css whose selector is exactly selector. */
function rule(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, `no ${selector} rule`).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at));
}

describe("where readers find it", () => {
  test("is a built page, under the World desk", () => {
    expect(isBuilt("/world/war-monitor")).toBe(true);
    expect(isBuilt("/world")).toBe(true);
    expect(plannedPage("/world")).toBeNull();
  });

  test("is reached through the header's World tab, not a link of its own in the top strip", () => {
    expect(HEADER_NAV).toContainEqual({ kicker: "Art. VI", label: "World", href: "/world" });
    expect(HEADER_LINKS.map((l) => l.href)).not.toContain("/world/war-monitor");
  });
});

describe("what is happening now, above the yearly report", () => {
  const place: TopicPage = {
    topic: { id: "made-up-place", name: "A made-up place", kicker: "Art. I, Sec. 8", line: "A made-up strike before dawn.", keyDate: null, keyDateLabel: null, keyDateSource: null, closed: false },
    bills: [{ id: "us-119-sjres-900", identifier: "S.J.Res. 900", title: "A made-up resolution", lawNumber: null, statusText: "Placed on the calendar.", step: 2, stepName: "Out of committee", lastAction: "2026-04-28" }],
    votes: [vote],
    facts: [{ id: 1, day: "2026-12-28", clock: "01:57", says: "A made-up strike hits a made-up port.", saidBy: "Example News", source: "https://example.org/a", step: "hostilities" }],
    official: { notices: [{ url: "https://example.org/n", title: "A made-up fact sheet", office: "A made-up office", day: "2026-12-28", clock: "13:54" }], offices: [{ name: "A made-up office", answered: Date.parse("2026-12-28T20:15:00Z"), page: "https://example.org/made-up" }] },
  };
  const live = renderToStaticMarkup(<WarMonitorView votes={null} now={[place]} asOf={AS_OF} />);

  test("comes first, with its facts, the bills and the roll calls on it, and a way to its own page", () => {
    expect(live).toContain("Happening now");
    expect(live.indexOf("A made-up strike hits a made-up port.")).toBeLessThan(live.indexOf("Where the United States used force"));
    expect(live).toContain('href="/bills/us-119-sjres-900"');
    expect(live).toContain('href="/votes/us-119-2-h-900"');
    expect(live).toContain('href="/topics/made-up-place"');
  });

  test("says when the report to Congress is due, in words, before any script runs", () => {
    expect(live).toContain("Wed, Dec 30 at 1:57 AM ET");
    expect(live).toContain("Feb 28, 2027");
    expect(live).toContain('href="https://www.law.cornell.edu/uscode/text/50/1543"');
  });

  test("lists the government's own notices under a heading that says whose they are", () => {
    expect(live).toContain("From the U.S. government");
    expect(live).toContain('<a href="https://example.org/n" rel="noreferrer">A made-up fact sheet</a>');
  });

  test("is left out when nothing is", () => {
    expect(renderToStaticMarkup(<WarMonitorView votes={null} now={[]} asOf={AS_OF} />)).not.toContain("Happening now");
  });
});
