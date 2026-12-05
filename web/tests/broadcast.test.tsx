// The Yea or Nay graphics OBS loads: each scene shows the episode's own words, its sources and key facts, in the vote colors.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { YonDesk, YonDocument, YonEnd, YonHost, YonOpen, YonThumb } from "../components/broadcast/YeaOrNay.tsx";
import { frameScale, SCENES, sourceLine, type BroadcastEpisode } from "../lib/broadcast.ts";
import { isBuilt } from "../lib/routes.ts";

const episode: BroadcastEpisode = {
  id: "yon-test", title: "The Example Act", published: null, edition: "house", billIdentifier: "H.R. 1",
  question: "Should the House pass H.R. 1, the Example Act?", hook: "A TEST HOOK HERE", stake: "What a made-up bill would change",
  ticker: "A test ticker line",
  segments: ["The Question", "Bill Breakdown", "The Ledger", "For & Against", "Where They Stand", "Your Call"],
  sources: [
    { segment: "Bill Breakdown", publisher: "GovInfo", title: "Bill text", url: "https://example.org/text", dated: "2026-11-24" },
    { segment: "The Ledger", publisher: "Congressional Budget Office", title: "Cost estimate", url: "https://example.org/cbo", dated: null },
  ],
  facts: [{ segment: "Bill Breakdown", text: "It takes effect 180 days after enactment.", publisher: "GovInfo", title: "Bill text",
    url: "https://example.org/text" }],
};
const html = (node: ReactElement) => renderToStaticMarkup(node);
const scenes = (host: string | null) => [
  html(<YonOpen episode={episode} />), html(<YonHost episode={episode} segment="Bill Breakdown" host={host} />),
  html(<YonDesk episode={episode} segment="Bill Breakdown" host={host} />), html(<YonEnd episode={episode} host={host} />),
  html(<YonThumb episode={episode} />),
];

describe("a segment's source line", () => {
  test("names its first document, the publisher and the date", () => {
    expect(sourceLine(episode, "Bill Breakdown")).toBe("Source: Bill text, GovInfo, 2026-11-24");
    expect(sourceLine(episode, "The Ledger")).toBe("Source: Cost estimate, Congressional Budget Office");
  });

  test("is null for a segment with no source", () => {
    expect(sourceLine(episode, "Your Call")).toBeNull();
  });
});

describe("the Yea or Nay scenes", () => {
  test("are the five the pilot records with and the desk's document, each with a page OBS can load", () => {
    expect(SCENES).toEqual(["open", "host", "desk", "end", "thumb", "document"]);
    expect(SCENES.every((s) => isBuilt(`/broadcast/yea-or-nay/${s}`))).toBe(true);
  });

  test("the document scene fills the frame with our saved copy, without the PDF viewer's toolbar", () => {
    const page = html(<YonDocument fetchId={7} title="Bill text" />);
    expect(page).toContain('src="/broadcast/saved/7#toolbar=0&amp;navpanes=0&amp;view=FitH"');
    expect(page).toContain('title="Bill text"');
  });

  test("the host overlay shows the segment, the ticker and the segment's source, in the episode's own words", () => {
    const page = html(<YonHost episode={episode} segment="Bill Breakdown" host="Pat Example" />);
    expect(page).toContain("Bill Breakdown");
    expect(page).toContain("A test ticker line");
    expect(page).toContain("Source: Bill text, GovInfo, 2026-11-24");
    expect(page).toContain("Pat Example");
  });

  test("the host overlay is clear except for its graphics, so the keyed camera and set plate show through", () => {
    const frame = html(<YonHost episode={episode} segment="Bill Breakdown" host="Pat Example" />).match(/^<div style="([^"]*)"/)![1]!;
    expect(frame).toContain("background:transparent");
  });

  test("show no source line for a segment with no source, rather than a placeholder", () => {
    expect(html(<YonHost episode={episode} segment="Your Call" host="Pat Example" />)).not.toContain("Source:");
  });

  test("the desk shows the segment's key facts, each with the source it comes from", () => {
    const page = html(<YonDesk episode={episode} segment="Bill Breakdown" host="Pat Example" />);
    expect(page).toContain("It takes effect 180 days after enactment.");
    expect(page).toContain("GovInfo");
  });

  test("the end card lists every source of the episode, in rundown order", () => {
    const page = html(<YonEnd episode={episode} host="Pat Example" />);
    expect(page.indexOf("Bill text")).toBeGreaterThan(-1);
    expect(page.indexOf("Bill text")).toBeLessThan(page.indexOf("Cost estimate"));
  });

  test("the thumbnail carries the episode's hook and stake", () => {
    const page = html(<YonThumb episode={episode} />);
    expect(page).toContain("A TEST HOOK HERE");
    expect(page).toContain("What a made-up bill would change");
  });

  test("draw yea and nay in the vote colors", () => {
    for (const page of [html(<YonOpen episode={episode} />), html(<YonThumb episode={episode} />)]) {
      expect(page).toContain("#4F7BFF");
      expect(page).toContain("#F28C38");
    }
  });

  test("leave no design placeholder in brackets, and leave the host's name out when none is configured", () => {
    for (const page of [...scenes("Pat Example"), ...scenes(null)]) expect(page).not.toMatch(/\[[A-Z][^\]]*\]/);
    for (const page of scenes(null)) expect(page).not.toContain("Pat Example");
  });
});

describe("the frame", () => {
  test("is drawn at 1920 by 1080, or twice that for a 4K canvas, and nothing else", () => {
    expect(frameScale(undefined)).toBe(1);
    expect(frameScale("2")).toBe(2);
    expect(frameScale("7")).toBe(1);
  });
});
