"use client";
import { useEffect } from "react";
import { headerShade } from "../lib/studios.ts";

/** Keeps on the page how deep the shade under the header runs (`--stu-head-view`, `--stu-head-page`). Draws nothing. */
export function StudioPan() {
  useEffect(() => {
    const root = document.documentElement;
    const header = document.querySelector(".site-header");
    if (!header) throw new Error("The studio shades the site header, and this page has none");
    const shade = () => {
      const depth = headerShade(header.getBoundingClientRect().bottom, window.scrollY);
      root.style.setProperty("--stu-head-view", `${depth.inView}px`);
      root.style.setProperty("--stu-head-page", `${depth.onPage}px`);
    };
    const resized = new ResizeObserver(shade);
    resized.observe(header);
    window.addEventListener("scroll", shade, { passive: true });
    window.addEventListener("resize", shade);
    shade();
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", shade);
      window.removeEventListener("resize", shade);
      for (const name of ["--stu-head-view", "--stu-head-page"]) root.style.removeProperty(name);
    };
  }, []);
  return null;
}
