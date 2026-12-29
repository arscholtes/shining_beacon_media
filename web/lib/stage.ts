// What is on a studio's stage: nothing, the episode on its screen, or a skit. Only one at a time, so starting either stops the other.
import type { Strip } from "./backstage.ts";

type Skit = { on: "skit"; strips: Strip[]; /** which of them is playing */ at: number };
export type Stage = { on: "nothing" } | { on: "episode" } | Skit;
export const NOTHING: Stage = { on: "nothing" };

/** YouTube's player states: https://developers.google.com/youtube/iframe_api_reference#onStateChange */
const ENDED = 0, PLAYING = 1, PAUSED = 2;

/** @return [Stage] the stage once YouTube's player reports a state; a video paused by a skit leaves the skit playing */
export function afterPlayer(now: Stage, state: number): Stage {
  if (state === PLAYING) return { on: "episode" };
  return now.on === "episode" && (state === PAUSED || state === ENDED) ? NOTHING : now;
}

/** @return [Stage] the stage when a strip is over: the next one, or nothing after the last */
export function nextStrip(now: Skit): Stage {
  return now.at + 1 < now.strips.length ? { ...now, at: now.at + 1 } : NOTHING;
}

/**
 * Follows whether a studio is in the window while a skit plays in it. A skit can be started from further down the page, so the
 * studio may be out of the window at first, and that is not its reader leaving.
 * @param arrive run once, when the studio is first in the window
 * @param leave run when it has been in the window and is no longer
 * @return what to call with whether any of the studio is showing
 */
export function whileSeen(arrive: () => void, leave: () => void): (showing: boolean) => void {
  let seen = false;
  return (showing) => {
    if (showing && !seen) { seen = true; arrive(); }
    else if (!showing && seen) leave();
  };
}

let now: Stage = NOTHING;
const listeners = new Set<() => void>();
/** The page's one stage, which the screen and the crew both watch. */
export const stage = {
  get: (): Stage => now,
  set(next: Stage): void {
    if (next === now) return;
    now = next;
    listeners.forEach((run) => run());
  },
  subscribe(run: () => void): () => void {
    listeners.add(run);
    return () => { listeners.delete(run); };
  },
};

/**
 * @param today [string] today in Eastern time, YYYY-MM-DD
 * @param week [Strip[]] the week's strips so far, from every studio
 * @return the skit buttons of a show's page: today's, then the week's when it has others, each with its strips, oldest first
 */
export function skitsOf(showId: string, today: string, week: Strip[]): { label: string; strips: Strip[] }[] {
  const mine = week.filter((s) => s.showId === showId).sort((a, b) => a.date.localeCompare(b.date)), todays = mine.filter((s) => s.date === today);
  return [
    ...(todays.length ? [{ label: "Today’s skit", strips: todays }] : []),
    ...(mine.length > todays.length ? [{ label: mine.length > 1 ? "Play the week" : "This week’s skit", strips: mine }] : []),
  ];
}
