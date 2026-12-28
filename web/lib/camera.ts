// Where the studio's camera is on its sweep, so it can be sent to a person on the floor. It works out what the pan's styles
// (StudioBackdrop.module.css) draw: one sweep across in SWEEP_S seconds, easing in and out, then back.
import { LAYERS, SWEEP_S } from "./studios.ts";

const SWEEP = SWEEP_S * 1000;
/** The floor's layer, the one people stand on; and the drawing the pan is measured by, 4800 wide at a height of 900. */
const FLOOR = LAYERS[3]!, WALL = LAYERS[1]!;

const bezier = (a: number, b: number, s: number) => 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3;
/** @return [number] the share of the way along one axis of CSS's ease-in-out, given the share along the other */
function easing(share: number, given: [number, number], wanted: [number, number]): number {
  let low = 0, high = 1;
  for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; if (bezier(...given, mid) < share) low = mid; else high = mid; }
  return bezier(...wanted, (low + high) / 2);
}
const TIME: [number, number] = [0.42, 0.58], DISTANCE: [number, number] = [0, 1];

/** How far left the floor has moved when the camera is at the end of its sweep. */
const travel = (width: number, height: number) => (width - (WALL.width / 900) * height) * FLOOR.factor;

/** @return [number] where a place on the floor is across the window, in pixels, at a time in the pan */
export function floorX(time: number, at: number, width: number, height: number): number {
  const into = time % (2 * SWEEP), swept = (into > SWEEP ? 2 * SWEEP - into : into) / SWEEP;
  return (at * height) / 900 + easing(swept, TIME, DISTANCE) * travel(width, height);
}

/**
 * @param at [number] a place on the floor, in the drawing's units
 * @param now [number] the pan's time now, in milliseconds
 * @return [number] the nearest time in the pan that puts the place in the middle of the window, or as near as the room allows
 */
export function cameraTime(at: number, width: number, height: number, now: number): number {
  const share = Math.min(1, Math.max(0, (width / 2 - (at * height) / 900) / travel(width, height)));
  const into = share === 0 || share === 1 ? share * SWEEP : easing(share, DISTANCE, TIME) * SWEEP;
  const round = Math.floor(now / (2 * SWEEP)) * 2 * SWEEP;
  const times = [round - into, round + into, round + 2 * SWEEP - into, round + 2 * SWEEP + into].filter((t) => t >= 0);
  return times.reduce((best, t) => (Math.abs(t - now) < Math.abs(best - now) ? t : best));
}
