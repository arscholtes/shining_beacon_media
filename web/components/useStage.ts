"use client";
import { useSyncExternalStore } from "react";
import type { Strip } from "../lib/backstage.ts";
import { NOTHING, stage, type Stage } from "../lib/stage.ts";

/** @return [Stage] what is on the studio's stage now */
export function useStage(): Stage {
  return useSyncExternalStore(stage.subscribe, stage.get, () => NOTHING);
}

/** Plays skits in the page's studio, brought to fill the window so the crew stand where the page expects them. */
export function playSkits(strips: Strip[]): void {
  document.querySelector("[data-stretch]")!.scrollIntoView({ behavior: "smooth" });
  stage.set({ on: "skit", strips, at: 0 });
}

/** For a button that takes the pressed one's place: gives it the keyboard where it is, without scrolling to it. */
export const takeKeyboard = (button: HTMLButtonElement | null): void => button?.focus({ preventScroll: true });

/** Stops the skit and puts the keyboard on the button that plays it, which takes the Stop button's place inside `box`. */
export function stopSkit(box: HTMLElement): void {
  stage.set(NOTHING);
  setTimeout(() => box.querySelector("button")?.focus({ preventScroll: true }));
}
