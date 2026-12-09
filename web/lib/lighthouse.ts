// The lighthouse's moves, and what its stage shows at each moment of one, worked out the way the design canvas's
// LighthouseMoves board works it out. The moves and their timings are the canvas's own file, lighthouse-moves.json; the
// stage is components/broadcast/LighthouseStage.tsx.
import canvas from "./lighthouse-moves.json";

export type MoveId = "light.up" | "lamp.out" | "lamp.lap" | "lamp.source" | "lamp.hold" | "lamp.home" | "beam.wipe";
export type Move = { id: MoveId; name: string; seconds: number };

const IDS: readonly MoveId[] = ["light.up", "lamp.out", "lamp.lap", "lamp.source", "lamp.hold", "lamp.home", "beam.wipe"];

/** The canvas's seven moves, in its order. */
export const MOVES: Move[] = canvas.moves.map(({ id, name, seconds }) => {
  const known = IDS.find((m) => m === id);
  if (!known) throw new Error(`the canvas has a move this site does not draw: ${id}`);
  return { id: known, name, seconds };
});

/** The pages OBS loads, each at /broadcast/lighthouse/<page>: the tower at rest, then one per move. */
export const PAGES = ["offline", "light-up", "lamp-out", "lamp-lap", "lamp-source", "lamp-hold", "lamp-home", "beam-wipe"] as const;
export type PageName = (typeof PAGES)[number];

/** @return [boolean] whether the name is one of the lighthouse's pages */
export function isPage(name: string): name is PageName {
  return (PAGES as readonly string[]).includes(name);
}

/** The co-anchor as the lower third names it. The name is the boards' until the on-air name is chosen. */
export const COANCHOR = { name: "Claude", line: "CO-ANCHOR · AI · MADE BY ANTHROPIC" } as const;

/** Every value of the stage that changes over a move, as the board names them. */
export type Look = {
  lensOp: string; beamOp: string; raysOp: string; shutOp: string; panelOp: string; lampOp: string; ltOp: string; labelOp: string;
  lampMode: "listen" | "speak" | "cite" | "hold"; lampAnim: string; ghostAnim: string; lampDur: string; lampTf: string;
  flashAnim: string; label: string; labelC: string; wipeCls: string; openCls: string; citeCls: string;
};

type Rest = { place: "home" | "desk"; held: boolean; wiped: boolean };

const HOME: Rest = { place: "home", held: false, wiped: false };
const DESK: Rest = { place: "desk", held: false, wiped: false };
/** Where each page's move starts: the lamp where the move needs it. Shutters starts at the desk, where a show uses it. */
const STARTS: Record<Exclude<PageName, "offline">, Rest> = {
  "light-up": HOME, "lamp-out": HOME, "lamp-lap": HOME, "lamp-source": DESK, "lamp-hold": DESK, "lamp-home": DESK, "beam-wipe": HOME,
};
/** The flights, by the names of their keyframes in lighthouse.css. */
const FLIGHTS: Partial<Record<MoveId, string>> = { "lamp.out": "lhF-out", "lamp.lap": "lhF-lap", "lamp.home": "lhF-home" };
const LABELS = { listen: ["LISTENING", "#9DB2FF"], speak: ["SPEAKING", "#E8ECF7"], cite: ["READING A SOURCE", "#E8D9A8"], hold: ["HELD", "#C3CCE2"] } as const;
const AT_DESK = "translate3d(1558.0px,441.0px,0) scale(1.0000)";
const IN_LANTERN = "translate3d(590.0px,401.8px,0) scale(0.1380)";

/** @return [Rest] the state as a move begins: Shutters toggles the hold, and every move but a source or a wipe lets it go */
function begin(rest: Rest, id: MoveId): Rest {
  if (id === "lamp.hold") return { ...rest, held: !rest.held };
  if (id === "light.up") return { ...HOME };
  return id === "lamp.source" || id === "beam.wipe" ? rest : { ...rest, held: false };
}

/** @return [Rest] where a move leaves the lamp, and the frame wiped or not */
function finish(rest: Rest, id: MoveId): Rest {
  const place = id === "lamp.out" ? "desk" : id === "lamp.home" || id === "lamp.lap" || id === "light.up" ? "home" : rest.place;
  return { ...rest, place, wiped: id === "beam.wipe" ? !rest.wiped : rest.wiped };
}

/** @return [Look] the stage at e seconds into a move, or at rest when move is null */
function look(rest: Rest, move: Move | null, e: number): Look {
  const id = move?.id, desk = rest.place === "desk", flight = id ? FLIGHTS[id] : undefined;
  let lens = !desk && !rest.held, beam = lens, rays = lens, panel = desk, lt = desk, flash = false, label = desk, atDesk = desk;
  let mode: Look["lampMode"] = rest.held ? "hold" : "listen";
  if (id === "lamp.out") { lens = e < 0.35; beam = false; rays = e < 0.2; panel = e >= 3; mode = e < 4.3 ? "speak" : "listen"; lt = true; label = e >= 4.4; atDesk = true; }
  if (id === "lamp.lap") { lens = e < 0.35 || e >= 2.75; beam = e >= 2.95; rays = e < 0.2 || e >= 2.95; mode = "speak"; lt = true; flash = e >= 2.75; atDesk = false; }
  if (id === "lamp.home") { panel = e < 0.25; label = false; lens = e >= 3.15; beam = e >= 3.35; rays = e >= 3.35; mode = "speak"; lt = true; flash = e >= 3.15; atDesk = false; }
  const citing = id === "lamp.source" && e >= 0.2 && e < 3.6;
  if (id === "lamp.source") mode = citing ? "cite" : "speak";
  if (id === "light.up") { lens = e >= 1.8; beam = e >= 3; rays = e >= 2; flash = e >= 1.8 && e < 2.7; }
  const on = (b: boolean) => (b ? "1" : "0");
  return {
    lensOp: on(lens), beamOp: on(beam), raysOp: on(rays), shutOp: on(rest.held && !desk && !flight), panelOp: on(panel),
    lampOp: on(atDesk), ltOp: on(lt), labelOp: on(label), lampMode: mode,
    lampAnim: flight ?? "none", ghostAnim: flight ? `${flight}-g` : "none", lampDur: `${flight ? move!.seconds : 1}s`,
    lampTf: atDesk ? AT_DESK : IN_LANTERN, flashAnim: flash ? "lh-flash" : "none", label: LABELS[mode][0], labelC: LABELS[mode][1],
    wipeCls: id === "beam.wipe" ? (rest.wiped ? "lh-wrun lh-back" : "lh-wrun") : rest.wiped ? "lh-wB" : "lh-wA",
    openCls: id === "light.up" ? "lh-open" : "", citeCls: citing ? "lh-cite" : "",
  };
}

/** @return [Move | null] the move a page plays, or null for the tower at rest */
export function moveOf(page: PageName): Move | null {
  return page === "offline" ? null : MOVES.find((m) => m.id.replace(".", "-") === page)!;
}

/**
 * @param page the scene
 * @param seconds since the page loaded
 * @return [Look] the stage at that moment: the move while it plays, then where it leaves the lamp, for good
 */
export function lookAt(page: PageName, seconds: number): Look {
  const move = moveOf(page);
  if (!move) return look(HOME, null, 0);
  const during = begin(STARTS[page as Exclude<PageName, "offline">], move.id);
  return seconds < move.seconds ? look(during, move, seconds) : look(finish(during, move.id), null, 0);
}
