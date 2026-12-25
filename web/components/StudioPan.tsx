"use client";
import { useEffect } from "react";
import { panProgress } from "../lib/studios.ts";

/** Keeps `--stu-p` on the page at how far down the reader is, which is where the studio's camera stands. Draws nothing. */
export function StudioPan() {
  useEffect(() => {
    const root = document.documentElement;
    const pan = () => root.style.setProperty("--stu-p", String(panProgress(window.scrollY, root.scrollHeight, window.innerHeight)));
    window.addEventListener("scroll", pan, { passive: true });
    window.addEventListener("resize", pan);
    pan();
    return () => {
      window.removeEventListener("scroll", pan);
      window.removeEventListener("resize", pan);
      root.style.removeProperty("--stu-p");
    };
  }, []);
  return null;
}
