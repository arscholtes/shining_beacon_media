"use client";
import { useEffect } from "react";
import { headerShade, panProgress } from "../lib/studios.ts";

/** Keeps on the page where the studio's camera stands (`--stu-p`) and how deep the shade under the header runs (`--stu-head-view`, `--stu-head-page`). Draws nothing. */
export function StudioPan() {
  useEffect(() => {
    const root = document.documentElement;
    const header = document.querySelector(".site-header");
    if (!header) throw new Error("The studio shades the site header, and this page has none");
    const pan = () => {
      const shade = headerShade(header.getBoundingClientRect().bottom, window.scrollY);
      root.style.setProperty("--stu-p", String(panProgress(window.scrollY, root.scrollHeight, window.innerHeight)));
      root.style.setProperty("--stu-head-view", `${shade.inView}px`);
      root.style.setProperty("--stu-head-page", `${shade.onPage}px`);
    };
    const resized = new ResizeObserver(pan);
    resized.observe(header);
    window.addEventListener("scroll", pan, { passive: true });
    window.addEventListener("resize", pan);
    pan();
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", pan);
      window.removeEventListener("resize", pan);
      for (const name of ["--stu-p", "--stu-head-view", "--stu-head-page"]) root.style.removeProperty(name);
    };
  }, []);
  return null;
}
