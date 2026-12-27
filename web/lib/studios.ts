// Each show's studio, from the design canvas's seven Studio boards and the StudioDirectory board of Dec. 25. A studio is
// five layers of one long drawing that pan at different speeds, back and forth on a loop; the drawings are files under
// public/studios, cut from the boards. A crew works on its floor and becs stands on it, picked at random for each visit.
// The boards' sixth layer, the After Hours lighting, is left out until there is a schedule.

/** The directory board's three floors, from the dome down. */
export type Floor = "Under the dome" | "Main floor" | "Ground floor";

export type Studio = {
  num: number; room: string;
  /** the directory card's ground, border, the glow it has when it is the reader's show, and its bar along the bottom */
  card: string; accent: string; line: string; glow: string; bar: string;
};

export const STUDIOS: Record<string, Studio> = {
  "yea-or-nay": { num: 1, room: "Under the dome", card: "#0A1230", accent: "#4F7BFF", line: "#1D2E68", glow: "rgba(27,59,181,0.6)", bar: "linear-gradient(90deg, #4F7BFF 0 50%, #F28C38 50% 100%)" },
  "the-whip-count": { num: 2, room: "The tally room", card: "#07161C", accent: "#56E0C2", line: "#1C4D49", glow: "rgba(14,85,96,0.6)", bar: "#56E0C2" },
  "faithfully-executed": { num: 3, room: "West wing", card: "#0D1220", accent: "#E6EAF4", line: "#484C59", glow: "rgba(64,82,124,0.6)", bar: "#E6EAF4" },
  "so-ordered": { num: 4, room: "The old court chamber", card: "#11101A", accent: "#E2B654", line: "#493D2A", glow: "rgba(74,58,26,0.6)", bar: "#E2B654" },
  "the-several-states": { num: 5, room: "The long gallery", card: "#110E24", accent: "#B49CFF", line: "#3D345F", glow: "rgba(74,58,154,0.6)", bar: "#B49CFF" },
  "among-nations": { num: 6, room: "The treaty room", card: "#0B120C", accent: "#B7C96A", line: "#394325", glow: "rgba(85,102,43,0.6)", bar: "#B7C96A" },
  "in-congress-assembled": { num: 7, room: "The library in the crypt", card: "#0A0C14", accent: "#EADFC0", line: "#464542", glow: "rgba(138,119,72,0.6)", bar: "#EADFC0" },
};

/** The directory's rows, as the lighthouse is cut through from the west. */
export const FLOORS: { name: Floor; shows: string[] }[] = [
  { name: "Under the dome", shows: ["yea-or-nay"] },
  { name: "Main floor", shows: ["the-whip-count", "the-several-states", "among-nations", "faithfully-executed"] },
  { name: "Ground floor", shows: ["so-ordered", "in-congress-assembled"] },
];

/** The five layers, back to front: each drawing's width at a height of 900, and how fast it moves against the camera. */
export const LAYERS: { width: number; factor: number }[] = [
  { width: 3000, factor: 0.3 }, { width: 4800, factor: 1 }, { width: 5376, factor: 1.12 }, { width: 5856, factor: 1.22 }, { width: 7440, factor: 1.55 },
];

/** How far the camera travels, in the drawings' units, from the top of the page to the bottom. */
export const SPAN = 3200;

/** The lighthouse, cut through, over the directory. */
export const DIRECTORY_DRAWING = "/studios/directory.svg";

/** @return [string] the file of a studio's layer, back (0) to front (4) */
export function layerHref(showId: string, layer: number): string {
  return `/studios/${showId}/l${layer}.svg`;
}

/** @return [string] the file of a show's mark on its directory card */
export function markHref(showId: string): string {
  return `/studios/marks/${showId}.svg`;
}

/** @return [number[]] how far each layer is moved, back to front, with the camera `camera` units along the pan */
export function cameraAt(camera: number): number[] {
  return LAYERS.map((l) => Math.round(-camera * l.factor) || 0);
}

/** @return [number[]] where the camera stands for each of the eight still shots that replace the pan when motion is off */
export function shotCameras(): number[] {
  return Array.from({ length: 8 }, (_, i) => (i * SPAN) / 7);
}

/**
 * How deep the shade under the site's see-through header runs, so the studio's lit signs never read as part of it.
 * @param headerBottom the header's bottom edge, from the top of the window
 * @return [{ inView: number, onPage: number }] what is left of the header in the window, for the moving studio, and its
 *   depth from the top of the page, for the still one
 */
export function headerShade(headerBottom: number, scrollY: number): { inView: number; onPage: number } {
  return { inView: Math.max(0, Math.round(headerBottom)), onPage: Math.round(headerBottom + scrollY) };
}

/** How long one sweep of the pan takes, end to end, in seconds; it then sweeps back. */
export const SWEEP_S = 60;

/** When the studios move: the still shots take over on very tall windows, where one window-high drawing would be huge, and when motion is off. */
export const MOVING = "(max-height: 2400px) and (prefers-reduced-motion: no-preference)";

/** How long the /shows lineup takes to switch from one studio to the next, in milliseconds. */
export const TRANSITION_MS = 950;

/**
 * Which show's panel the window is on: the last one whose top the window's middle has reached, so it switches at the same
 * point going down and coming back up.
 * @param middle the window's middle, measured the same way as the tops
 * @param tops the top of each panel, in the lineup's order
 * @return [number] the panel's place in the lineup, from 0
 */
export function showAt(middle: number, tops: number[]): number {
  const reached = tops.findLastIndex((top) => middle >= top);
  return Math.max(0, reached);
}

/** The crew's jobs, besides the director, who is on about half the visits and drawn to stand out. */
export const CREW_KINDS = ["camera", "boom", "ladder", "producer"] as const;
export type CrewKind = (typeof CREW_KINDS)[number] | "director";

/** Where a person can stand, along the floor's layer (5856 wide at a height of 900). */
export const FLOOR_SPOTS = [520, 1260, 2000, 2740, 3480, 4220, 4960];
/** Among Nations' desk computer, where nobody else stands. */
export const RIG_SPOT = 2740;

/**
 * The walker's pace. A half step moves the body (travel / seconds) * (cycle / 2), and the planted foot sweeps
 * 2 * leg-length * sin(swing), so the two match and the feet do not slide.
 * travel and height are in vh, the floor layer's height being the window's.
 */
export const WALK = { seconds: 18, travel: 250, cycle: 0.95, swing: 24, leg: 64, drawing: 320, height: 40.9 } as const;

export type Look = { skin: string; hair: string; shirt: string; pants: string };
export type CrewMember = { kind: CrewKind; at: number; look: Look };
/** Who is on the floor for one visit: the crew, where becs stands, and whether the studio has its desk computer. */
export type Visit = { crew: CrewMember[]; becsAt: number; rig: boolean };

const SKIN = ["#F2D3B3", "#E0AC7E", "#C68A5E", "#8D5A3B", "#5C3A24"];
const HAIR = ["#2B1D14", "#5A3A22", "#A0662E", "#D9C07A", "#1A1A1A", "#8C8C8C"];
const SHIRT = ["#3F6FB5", "#4E7F6E", "#7A6BB0", "#B8893E", "#5D6B82", "#2F8F86", "#8A5A9E"];
const PANTS = ["#1F2840", "#2B2F3A", "#3A3226", "#24303A"];

const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)]!;
/** @return [Look] a person's skin, hair and clothes, at random */
export const randomLook = (rand: () => number): Look => ({ skin: pick(SKIN, rand), hair: pick(HAIR, rand), shirt: pick(SHIRT, rand), pants: pick(PANTS, rand) });

/** @return [T[]] the list in a random order */
function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

/** @return [Visit] two to four of the crew at different places, the director on about half the visits, and becs at a free place */
export function pickVisit(showId: string, rand: () => number): Visit {
  const rig = showId === "among-nations";
  const spots = shuffled(FLOOR_SPOTS.filter((x) => !rig || x !== RIG_SPOT), rand);
  const people = 2 + Math.floor(rand() * 3);
  const director = rand() < 0.5;
  const jobs: CrewKind[] = shuffled(CREW_KINDS, rand).slice(0, director ? people - 1 : people);
  const kinds: CrewKind[] = director ? ["director", ...jobs] : jobs;
  return { crew: kinds.map((kind, i) => ({ kind, at: spots[i]!, look: randomLook(rand) })), becsAt: spots[kinds.length]!, rig };
}
