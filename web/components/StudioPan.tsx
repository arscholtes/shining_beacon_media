"use client";
import { useEffect, useRef } from "react";
import { headerShade, MOVING, showAt, TRANSITION_MS } from "../lib/studios.ts";

/**
 * Keeps on the page how deep the shade under the header runs (`--stu-head-view`, `--stu-head-page`). Behind the /shows
 * lineup it also switches the studio when the window's middle crosses into another show's panel. Draws nothing.
 * @param lineup whether it sits in the lineup's stage
 * @param to [number] on a stage that is told which studio to show, that studio's place in it, from 0
 */
export function StudioPan({ lineup = false, to }: { lineup?: boolean; to?: number }) {
  const told = useRef<Switcher | null>(null);
  useEffect(() => {
    if (to === undefined || !window.matchMedia(MOVING).matches) return;
    told.current ??= studioSwitcher(to);
    told.current.go(to);
  }, [to]);
  useEffect(() => () => { told.current?.stop(); told.current = null; }, []);
  useEffect(() => {
    const root = document.documentElement;
    const header = document.querySelector(".site-header");
    if (!header) throw new Error("The studio shades the site header, and this page has none");
    const switcher = lineup && window.matchMedia(MOVING).matches ? lineupSwitcher() : null;
    const shade = () => {
      const depth = headerShade(header.getBoundingClientRect().bottom, window.scrollY);
      root.style.setProperty("--stu-head-view", `${depth.inView}px`);
      root.style.setProperty("--stu-head-page", `${depth.onPage}px`);
    };
    const update = () => {
      shade();
      switcher?.follow();
    };
    const resized = new ResizeObserver(update);
    resized.observe(header);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      switcher?.stop();
      for (const name of ["--stu-head-view", "--stu-head-page"]) root.style.removeProperty(name);
    };
  }, [lineup]);
  return null;
}

type Switcher = { rooms: number; go: (target: number) => void; stop: () => void };

/** @return [HTMLElement] the stage that holds the page's stacked studios */
function stackedStage(): HTMLElement {
  const stage = document.querySelector<HTMLElement>("[data-lineup-stage]");
  if (!stage) throw new Error("The lineup's studios are missing from the page");
  return stage;
}

/**
 * Switches the lineup's studio at the point where the window's middle crosses into the next panel. The stage fades in once
 * the window's middle reaches the first panel, so the top of the page keeps the Shows tab's photo.
 * @return [{ follow, stop }] what to run on every scroll, and what stops a switch in progress
 */
function lineupSwitcher(): { follow: () => void; stop: () => void } {
  const panels = [...document.querySelectorAll<HTMLElement>("[data-lineup-panel]")];
  const tops = () => panels.map((p) => p.getBoundingClientRect().top);
  const { rooms, go, stop } = studioSwitcher(showAt(window.innerHeight / 2, tops())), stage = stackedStage();
  if (panels.length !== rooms) throw new Error(`The lineup has ${panels.length} panels and ${rooms} studios`);
  const follow = () => {
    const middle = window.innerHeight / 2, now = tops();
    stage.toggleAttribute("data-shown", middle >= now[0]!);
    go(showAt(middle, now));
  };
  return { follow, stop };
}

/**
 * Shows one of the stacked studios at a time. A switch plays the hologram (`--stu-holo`, 0 to 1) on its own clock; going back
 * mid-switch runs it backwards from where it is.
 * @param first [number] the studio to start on
 */
function studioSwitcher(first: number): Switcher {
  const stage = stackedStage(), rooms = [...stage.querySelectorAll<HTMLElement>("[data-lineup-studio]")];
  let on = first;
  let move: { to: number; run: Animation } | null = null;
  const mark = () => rooms.forEach((room, i) => {
    const role = move && i === move.to ? "in" : i === on ? (move ? "out" : "on") : null;
    if (role) room.dataset.role = role;
    else delete room.dataset.role;
  });
  const start = (to: number) => {
    const run = stage.animate([{ "--stu-holo": 0 }, { "--stu-holo": 1 }], { duration: TRANSITION_MS, easing: "ease-in-out", fill: "forwards" });
    move = { to, run };
    run.onfinish = () => {
      if (run.playbackRate > 0) on = to;
      move = null;
      mark();
      run.cancel();
    };
    mark();
  };
  const go = (target: number) => {
    if (!move) {
      if (target !== on) start(target);
      return;
    }
    const forward = move.run.playbackRate > 0;
    if (target === (forward ? move.to : on)) return;
    if (target === (forward ? on : move.to)) {
      move.run.reverse();
      return;
    }
    if (forward) on = move.to;
    move.run.cancel();
    move = null;
    if (target === on) mark();
    else start(target);
  };
  mark();
  return { rooms: rooms.length, go, stop: () => move?.run.cancel() };
}
