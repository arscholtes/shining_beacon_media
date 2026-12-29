// What the studios' drawings are made of: where the middle of each layer is, shapes, shades, and numbers that repeat.
import { LAYERS, SPAN } from "../lib/studios.ts";

export const CENTRE = LAYERS.map((l) => (SPAN / 2) * l.factor + 800);
export const n = (x: number) => String(Math.round(x * 10) / 10);
export const rect = (x: number, y: number, w: number, h: number, fill: string, more = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${more && ` ${more}`}/>`;
export const steps = (from: number, to: number, by: number) => Array.from({ length: Math.max(0, Math.ceil((to - from) / by)) }, (_, i) => from + i * by);
export const fade = (id: string, stops: [number, string, number?][], across = false) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${across ? 1 : 0}" y2="${across ? 0 : 1}">${stops.map(([at, c, o]) => `<stop offset="${at}" stop-color="${c}"${o === undefined ? "" : ` stop-opacity="${o}"`}/>`).join("")}</linearGradient>`;
export const glow = (id: string, colour: string, strength: number) => `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${strength}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`;

/** @return [() => number] the same numbers every time, so a redrawn room changes only where the drawing does */
export function dice(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

/** Buildings along a horizon, some of their windows lit. */
export function skyline(width: number, foot: number, tallest: number, fill: string, light: string, roll: () => number): string {
  let out = "", x = 0;
  while (x < width) {
    const w = 30 + roll() * 60, h = tallest * (0.25 + roll() * 0.75);
    out += rect(x, foot - h, w, h, fill);
    for (let i = 0; i < h / 26; i++) out += rect(x + 5 + roll() * (w - 14), foot - h + 8 + roll() * (h - 18), 4, 5, light, `opacity="${n(0.35 + roll() * 0.5)}"`);
    x += w + (roll() < 0.4 ? 10 : 0);
  }
  return out;
}

export const camera = (x: number, h: number) => `<g fill="#04060c" transform="translate(${x} 900) scale(${h / 100})"><path d="M-3-50h6V-8l20 8h-46l20-8z"/><rect x="-26" y="-80" width="44" height="28" rx="3"/><rect x="18" y="-74" width="15" height="16"/><rect x="-14" y="-92" width="20" height="10" rx="2"/><circle cx="-20" cy="-74" r="2" fill="#e5484d"/></g>`;
