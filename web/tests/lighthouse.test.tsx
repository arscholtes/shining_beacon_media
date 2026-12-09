// The lighthouse scenes OBS loads: the canvas's seven moves and the tower at rest, each a page that plays its move from
// the top and then holds where the move leaves the lamp.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LighthousePlayer } from "../components/broadcast/LighthousePlayer.tsx";
import { LighthouseStage } from "../components/broadcast/LighthouseStage.tsx";
import { COANCHOR, isPage, lookAt, MOVES, PAGES, type PageName } from "../lib/lighthouse.ts";
import { isBuilt } from "../lib/routes.ts";

/** @return [number[]] every moment from 0 up to (not including) the end, a twentieth of a second apart */
const moments = (seconds: number) => Array.from({ length: Math.round(seconds * 20) }, (_, i) => i / 20);
const seconds = (page: PageName) => MOVES.find((m) => m.id.replace(".", "-") === page)!.seconds;

describe("the moves", () => {
  test("are the canvas's seven, with its names and lengths", () => {
    expect(MOVES.map((m) => [m.id, m.name, m.seconds])).toEqual([
      ["light.up", "Lighting up", 6.0], ["lamp.out", "Out to the desk", 4.8], ["lamp.lap", "One lap", 3.4],
      ["lamp.source", "Shows its source", 4.0], ["lamp.hold", "Shutters", 0.6], ["lamp.home", "Home", 3.8], ["beam.wipe", "Beam wipe", 1.6],
    ]);
  });

  test("each has a page OBS can load, and so does the tower at rest", () => {
    expect(PAGES).toEqual(["offline", "light-up", "lamp-out", "lamp-lap", "lamp-source", "lamp-hold", "lamp-home", "beam-wipe"]);
    expect(PAGES.every((p) => isBuilt(`/broadcast/lighthouse/${p}`))).toBe(true);
    expect(isPage("lamp-out")).toBe(true);
    expect(isPage("lamp.out")).toBe(false);
    expect(isPage("nothing")).toBe(false);
  });
});

describe("Offline", () => {
  test("is the tower at rest whenever it is looked at: the lamp home and lit, the beam turning, nothing at the desk", () => {
    for (const t of [0, 5, 600]) {
      expect(lookAt("offline", t)).toMatchObject({ lensOp: "1", beamOp: "1", raysOp: "1", lampOp: "0", panelOp: "0", ltOp: "0", openCls: "" });
    }
  });
});

describe("Lighting up", () => {
  test("starts dark, lights the lamp at 1.8 s, opens the rays at 2.0 s and turns the beam at 3.0 s", () => {
    expect(lookAt("light-up", 0)).toMatchObject({ lensOp: "0", beamOp: "0", raysOp: "0", openCls: "lh-open" });
    expect(lookAt("light-up", 1.75).lensOp).toBe("0");
    expect(lookAt("light-up", 1.8)).toMatchObject({ lensOp: "1", flashAnim: "lh-flash" });
    expect(lookAt("light-up", 1.95).raysOp).toBe("0");
    expect(lookAt("light-up", 2.0).raysOp).toBe("1");
    expect(lookAt("light-up", 2.95).beamOp).toBe("0");
    expect(lookAt("light-up", 3.0).beamOp).toBe("1");
  });

  test("ends at 6 s on the Offline picture and stays there", () => {
    expect(lookAt("light-up", 5.95).openCls).toBe("lh-open");
    for (const t of [6, 60]) expect(lookAt("light-up", t)).toEqual(lookAt("offline", t));
  });
});

describe("the lamp's moves", () => {
  test("Out to the desk flies the lamp out for 4.8 s, opens the desk at 3.0 s and leaves the lamp there listening", () => {
    expect(lookAt("lamp-out", 1)).toMatchObject({ lampAnim: "lhF-out", lampDur: "4.8s", panelOp: "0" });
    expect(lookAt("lamp-out", 3.0).panelOp).toBe("1");
    expect(lookAt("lamp-out", 4.35).labelOp).toBe("0");
    expect(lookAt("lamp-out", 4.4).labelOp).toBe("1");
    expect(lookAt("lamp-out", 4.8)).toMatchObject({ lampAnim: "none", lampOp: "1", panelOp: "1", label: "LISTENING", lampMode: "listen" });
  });

  test("One lap goes out and back into the lantern in 3.4 s, the beam turning again at 2.95 s", () => {
    expect(lookAt("lamp-lap", 1)).toMatchObject({ lampAnim: "lhF-lap", lampDur: "3.4s", beamOp: "0" });
    expect(lookAt("lamp-lap", 2.95).beamOp).toBe("1");
    expect(lookAt("lamp-lap", 3.4)).toMatchObject({ lampAnim: "none", lampOp: "0", beamOp: "1", panelOp: "0" });
  });

  test("Home flies the lamp from the desk into the lantern in 3.8 s, the beam turning again at 3.35 s", () => {
    expect(lookAt("lamp-home", 0)).toMatchObject({ lampAnim: "lhF-home", lampDur: "3.8s" });
    expect(lookAt("lamp-home", 3.3).beamOp).toBe("0");
    expect(lookAt("lamp-home", 3.35).beamOp).toBe("1");
    expect(lookAt("lamp-home", 3.8)).toMatchObject({ lampAnim: "none", lampOp: "0", panelOp: "0", beamOp: "1" });
  });

  test("Shows its source opens the gilt rays behind the lamp from 0.2 s to 3.6 s, and the lamp stays at the desk", () => {
    expect(lookAt("lamp-source", 0.15)).toMatchObject({ citeCls: "", lampMode: "speak" });
    expect(lookAt("lamp-source", 0.2)).toMatchObject({ citeCls: "lh-cite", lampMode: "cite", label: "READING A SOURCE" });
    expect(lookAt("lamp-source", 3.6).citeCls).toBe("");
    expect(lookAt("lamp-source", 4.0)).toMatchObject({ lampOp: "1", panelOp: "1", lampMode: "listen" });
  });

  test("Shutters shuts the light at the desk at once and keeps it shut", () => {
    for (const t of [0, 0.6, 60]) expect(lookAt("lamp-hold", t)).toMatchObject({ lampMode: "hold", label: "HELD", lampOp: "1" });
  });

  test("Beam wipe sweeps the frame for 1.6 s and leaves it wiped", () => {
    expect(lookAt("beam-wipe", 0.5).wipeCls).toBe("lh-wrun");
    expect(lookAt("beam-wipe", 1.6).wipeCls).toBe("lh-wB");
    expect(lookAt("offline", 0).wipeCls).toBe("lh-wA");
  });
});

describe("the lower third that says it is an AI", () => {
  test("is up for the whole of every move that takes the lamp out of the lantern, and for as long as the lamp is at the desk", () => {
    for (const page of ["lamp-out", "lamp-lap", "lamp-home", "lamp-source", "lamp-hold"] as const) {
      for (const t of moments(seconds(page))) expect([page, t, lookAt(page, t).ltOp]).toEqual([page, t, "1"]);
    }
    for (const page of ["lamp-out", "lamp-source", "lamp-hold"] as const) expect(lookAt(page, 600).ltOp).toBe("1");
  });

  test("is down while the lamp is home in the lantern", () => {
    for (const t of moments(6)) expect(lookAt("light-up", t).ltOp).toBe("0");
    for (const page of ["offline", "light-up", "lamp-lap", "lamp-home", "beam-wipe"] as const) expect(lookAt(page, 600).ltOp).toBe("0");
  });
});

describe("the stage", () => {
  const html = (page: PageName, t: number) => renderToStaticMarkup(<LighthouseStage look={lookAt(page, t)} />);

  test("is the full 1920 by 1080 frame", () => {
    expect(html("offline", 0)).toMatch(/^<div class="lh-stage[^"]*" style="[^"]*width:1920px;height:1080px/);
  });

  test("names the co-anchor and says it is an AI, in the lower third", () => {
    expect(COANCHOR).toEqual({ name: "Claude", line: "CO-ANCHOR · AI · MADE BY ANTHROPIC" });
    const page = html("lamp-out", 4.8);
    expect(page).toContain(`>${COANCHOR.name}<`);
    expect(page).toContain(COANCHOR.line);
  });

  test("sets its type in the site's fonts", () => {
    const page = html("light-up", 3);
    for (const font of ["--font-display", "--font-serif", "--font-mono"]) expect(page).toContain(`var(${font})`);
    expect(page).not.toMatch(/font-family:'(IBM Plex Mono|Newsreader|Libre Caslon Display|Inter)'/);
  });

  test("leaves no design placeholder in brackets, at the start or the end of any page", () => {
    for (const page of PAGES) {
      for (const t of [0, 600]) expect(html(page, t)).not.toMatch(/\[[A-Z][^\]]*\]/);
    }
  });

  test("the player draws a page's first frame before its clock starts", () => {
    for (const page of PAGES) {
      expect(renderToStaticMarkup(<LighthousePlayer page={page} />)).toBe(html(page, 0));
    }
  });
});
