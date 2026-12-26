// The World desk: who holds which power abroad, the Senate's treaty and ambassador votes, the kinds of international
// agreement, the War Monitor's places, and the resolutions filed to block an arms sale. What the record does not hold
// yet is left out, never shown as a placeholder.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { WorldDeskView } from "../components/WorldDeskView.tsx";
import type { ArmsResolution, SenateVote } from "../lib/db/world.ts";
import { isBuilt, plannedPage } from "../lib/routes.ts";
import { AUTHORITIES, CLOCK, PLACES } from "../lib/war-monitor.ts";
import { EPIGRAPH, POWERS, PROMISES, SOURCES } from "../lib/world.ts";

const treaty: SenateVote = {
  id: "us-118-1-s-172", date: "2023-06-22", motion: "Resolution of Ratification for Treaty Document No. 112-8",
  result: "Resolution of Ratification Agreed to", threshold: "2/3", yea: 95, nay: 2, sourceId: "senate-votes",
};
const ambassador: SenateVote = {
  id: "us-119-2-s-900", date: "2026-12-20", motion: "Confirmation: A. Made-up Nominee, of Indiana, to be Ambassador of the United States of America to the Republic of Colombia",
  result: "Nomination Rejected", threshold: "1/2", yea: 44, nay: 54, sourceId: "senate-votes",
};
const voted: ArmsResolution = {
  id: "us-119-sjres-900", identifier: "S.J.Res. 900", introduced: "2026-03-19", sourceId: "govinfo-billstatus",
  title: "A joint resolution providing for congressional disapproval of the proposed foreign military sale to a made-up country of certain defense articles and services.",
  votes: [{ id: "us-119-2-s-901", chamber: "U.S. Senate", date: "2026-04-15", question: "On the Motion to Discharge", result: "Motion to Discharge Rejected", yea: 36, nay: 63 }],
};
const filed: ArmsResolution = {
  id: "us-119-hjres-902", identifier: "H.J.Res. 902", introduced: "2026-07-02", sourceId: "govinfo-billstatus",
  title: "Providing for congressional disapproval of the proposed foreign military sale to another made-up country of certain defense articles and services.",
  votes: [],
};

const render = (over: Partial<Parameters<typeof WorldDeskView>[0]> = {}) =>
  renderToStaticMarkup(<WorldDeskView congress={119} treaties={[treaty]} ambassadors={[ambassador]} arms={[filed, voted]} sources={null} {...over} />);
const page = render();
const empty = render({ congress: null, treaties: [], ambassadors: [], arms: [] });

describe("the World desk's opening", () => {
  test("names the desk and sends readers to the War Monitor and to Among Nations", () => {
    expect(page).toContain("The United States, among nations");
    expect(page).toContain("Article VI · The world desk");
    expect(page).toMatch(/<a [^>]*href="\/world\/war-monitor"[^>]*>Enter the War Monitor<\/a>/);
    expect(page).toMatch(/<a [^>]*href="\/shows\/among-nations"[^>]*>Watch Among Nations<\/a>/);
  });

  test("offers no alerts, since there is no alert of that kind and no mail is sent", () => {
    expect(page).not.toContain("Get world alerts");
  });
});

describe("who holds which power", () => {
  test("is the President, the Senate and the Congress, each with its article and section", () => {
    expect(POWERS.map((p) => [p.who, p.cite])).toEqual([
      ["The President", "Art. II, §§ 2–3"], ["The Senate", "Art. II, § 2"], ["The Congress", "Art. I, § 8"]]);
    for (const p of POWERS) expect(page).toContain(p.who);
  });

  test("quotes the Constitution in the National Archives transcription's own words", () => {
    expect(POWERS.flatMap((p) => p.quotes)).toEqual([
      "The President shall be Commander in Chief of the Army and Navy of the United States",
      "he shall receive Ambassadors and other public Ministers",
      "to make Treaties, provided two thirds of the Senators present concur",
      "by and with the Advice and Consent of the Senate, shall appoint Ambassadors, other public Ministers and Consuls",
      "To declare War",
      "To regulate Commerce with foreign Nations",
    ]);
    for (const q of POWERS.flatMap((p) => p.quotes)) expect(page).toContain(`“${q}”`);
    expect(page).toContain('href="https://www.archives.gov/founding-docs/constitution-transcript"');
  });
});

describe("the Senate's treaty votes", () => {
  test("show each resolution of ratification in the Senate's words, with its date, tally, the vote required and its result, linking to the roll call", () => {
    expect(page).toContain("The Senate’s treaty votes");
    expect(page).toContain("Resolution of Ratification for Treaty Document No. 112-8");
    expect(page).toContain('href="/votes/us-118-1-s-172"');
    expect(page).toContain("Jun 22, 2023");
    expect(page).toContain("Resolution of Ratification Agreed to");
    expect(page).toContain("Required: 2/3");
    expect(page).toMatch(/>95<\/span>–<span[^>]*>2</);
  });

  test("explain two thirds of what, and that the Senate does not itself ratify, in the Senate's own account", () => {
    expect(page).toContain("Two thirds of what?");
    expect(page).toContain("Two thirds of the senators present, not of all one hundred.");
    expect(page).toContain("67");
    expect(page).toContain("The Senate does not ratify treaties.");
    expect(page).toContain("ratification takes place when the United States and the other country or countries exchange the instruments of ratification.");
    expect(page).not.toContain("the President then ratifies");
    expect(page).toContain('href="https://www.senate.gov/about/powers-procedures/treaties.htm"');
  });

  test("say so when the record holds none", () => {
    expect(empty).toContain("The record holds no treaty vote yet.");
  });

  test("leave out the pending treaties and their tracker until a loader brings them", () => {
    expect(page).not.toContain("Treaties waiting in the Senate");
    expect(page).not.toContain("Ratified by the President");
  });
});

describe("the deals that never reach the Senate", () => {
  test("are three kinds of promise, each with who has to approve it", () => {
    expect(PROMISES.map((p) => [p.approval, p.kind])).toEqual([
      ["Two thirds of the Senate", "A treaty"],
      ["A majority of both chambers", "A congressional-executive agreement"],
      ["No vote at all", "A sole executive agreement"],
    ]);
    for (const p of PROMISES) expect(page).toContain(p.kind);
  });

  test("say only what their sources say: all comprehensive free trade agreements, not most trade agreements", () => {
    expect(page).toContain("All of the country’s comprehensive free trade agreements, NAFTA and the USMCA among them, were made this way.");
    expect(page).not.toContain("Most trade agreements");
    expect(page).toContain('href="https://www.congress.gov/crs_external_products/R/HTML/R47679.html"');
  });

  test("cite the Case-Zablocki Act where the U.S. Code has it", () => {
    expect(page).toContain("1 U.S.C. 112b");
    expect(page).toContain('href="https://www.law.cornell.edu/uscode/text/1/112b"');
  });

  test("leave out the agreements lately reported to Congress until their dates can be read", () => {
    expect(page).not.toContain("Lately reported to Congress");
  });
});

describe("ambassadors and envoys", () => {
  test("are this Congress's confirmation votes on them, in the Senate's words, with its own result word, linking to each roll call", () => {
    expect(page).toContain("Ambassadors and envoys");
    expect(page).toContain("119th Congress");
    expect(page).toContain("to be Ambassador of the United States of America to the Republic of Colombia");
    expect(page).toContain("Nomination Rejected");
    expect(page).toContain('href="/votes/us-119-2-s-900"');
    expect(page).toContain("Dec 20, 2026");
  });

  test("say that nominations confirmed together are not listed, since those votes do not name the posts", () => {
    expect(page).toContain("en bloc");
  });

  test("say so when the record holds none", () => {
    expect(empty).toContain("The record holds no confirmation vote on an ambassador or envoy yet.");
  });

  test("leave out the pending nominations and their figures until a loader brings them", () => {
    expect(page).not.toContain("How a nomination moves");
    expect(page).not.toContain("the median wait");
  });
});

describe("war powers", () => {
  test("shows the War Monitor's eight places in the report's order, each with its authority", () => {
    let at = -1;
    for (const p of PLACES) {
      const next = page.indexOf(`>${p.code}<`, at + 1);
      expect(next, p.code).toBeGreaterThan(at);
      expect(page.indexOf(p.name, next), p.name).toBeGreaterThan(next);
      at = next;
    }
    for (const a of Object.values(AUTHORITIES)) expect(page).toContain(a.label);
  });

  test("shows the War Powers clock and enters the station", () => {
    for (const c of CLOCK) expect(page).toContain(c.span);
    expect(page).toMatch(/<a [^>]*href="\/world\/war-monitor"[^>]*>Enter the station<\/a>/);
  });
});

describe("arms sales", () => {
  test("states the review periods and the joint resolution as 22 U.S.C. 2776 does", () => {
    expect(page).toContain("30 days");
    expect(page).toContain("15 for NATO members and five other close allies");
    expect(page).toContain("by enacting a joint resolution");
    expect(page).toContain('href="https://www.law.cornell.edu/uscode/text/22/2776"');
  });

  test("list this Congress's resolutions to block a sale, each linking to its bill, with the roll calls held on it", () => {
    expect(page).toContain('href="/bills/us-119-sjres-900"');
    expect(page).toContain('href="/bills/us-119-hjres-902"');
    expect(page).toContain('href="/votes/us-119-2-s-901"');
    expect(page).toContain("Motion to Discharge Rejected");
    expect(page).toContain("2 resolutions filed in the 119th Congress");
    expect(page).toContain("1 with a roll call");
  });

  test("put the resolutions that got a roll call first", () => {
    expect(page.indexOf("S.J.Res. 900")).toBeLessThan(page.indexOf("H.J.Res. 902"));
  });

  test("say so when the record holds none", () => {
    expect(empty).toContain("The record holds no resolution to block an arms sale yet.");
  });

  test("leave out the review clocks, sanctions renewals and aid figures until loaders bring them", () => {
    expect(page).not.toMatch(/Day \d+ of/);
    expect(page).not.toContain("Renew by");
    expect(page).not.toContain("paid out");
  });
});

describe("the whole page", () => {
  test("closes on Article VI's supremacy clause, in the transcription's words", () => {
    expect(EPIGRAPH.cite).toBe("Article VI");
    expect(EPIGRAPH.text).toContain("and all Treaties made, or which shall be made, under the Authority of the United States, shall be the supreme Law of the Land");
    expect(page).toContain(EPIGRAPH.text);
  });

  test("holds no placeholder, sample, episode list or time slot", () => {
    for (const html of [page, empty]) {
      expect(html).not.toContain("[");
      expect(html).not.toContain("SAMPLE");
      expect(html).not.toContain("From the desk");
      expect(html).not.toMatch(/\b\d{1,2}(:\d{2})?\s?(AM|PM|a\.m\.|p\.m\.)/);
    }
  });

  test("links every outside source it rests on", () => {
    for (const s of SOURCES) expect(page).toContain(`href="${s.url.replace(/&/g, "&amp;")}"`);
  });

  test("has every link open a page", () => {
    const inside = [...page.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]!);
    expect(inside.length).toBeGreaterThan(5);
    for (const href of inside) expect(isBuilt(href), href).toBe(true);
    for (const m of page.matchAll(/href="([^"/][^"]*)"/g)) expect(m[1]).toMatch(/^https:\/\//);
  });

  test("is a built page", () => {
    expect(isBuilt("/world")).toBe(true);
    expect(plannedPage("/world")).toBeNull();
  });
});
