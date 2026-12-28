"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * Runs something once, when an element first comes into the window.
 * @param margin how far inside the window's bottom edge it has to be, as a CSS length
 * @return what stops waiting
 */
export function whenInView(element: Element, margin: string, run: () => void): () => void {
  const watch = new IntersectionObserver(([entry]) => {
    if (!entry!.isIntersecting) return;
    watch.disconnect();
    run();
  }, { rootMargin: `0px 0px -${margin} 0px` });
  watch.observe(element);
  return () => watch.disconnect();
}

/**
 * Holds back the animation inside it while it is below the window, and lets it play when a reader scrolls to it. The styles
 * decide what waiting looks like, by data-play. One already in the window plays as the page opens.
 */
export function PlayInView({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (box.current!.getBoundingClientRect().top < window.innerHeight * 0.9) return;
    setWaiting(true);
    return whenInView(box.current!, "10%", () => setWaiting(false));
  }, []);
  return <div ref={box} data-play={waiting ? "waiting" : "shown"}>{children}</div>;
}
