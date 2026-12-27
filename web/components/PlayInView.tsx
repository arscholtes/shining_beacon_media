"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";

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
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      setWaiting(false);
      watch.disconnect();
    }, { rootMargin: "0px 0px -10% 0px" });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return <div ref={box} data-play={waiting ? "waiting" : "shown"}>{children}</div>;
}
