// Each show's studio, from the design canvas's seven Studio boards and the StudioDirectory board of Dec. 25. A studio is
// five layers of one long drawing that pan at different speeds as the reader scrolls; the drawings are files under
// public/studios, cut from the boards. The boards' sixth layer, the After Hours lighting, is left out until there is a
// schedule.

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

/** @return [number] how far down the page the reader is, 0 to 1 to four places; 0 when the page barely scrolls */
export function panProgress(scrollY: number, scrollHeight: number, innerHeight: number): number {
  const max = scrollHeight - innerHeight;
  return max > 40 ? Number(Math.min(1, Math.max(0, scrollY / max)).toFixed(4)) : 0;
}
