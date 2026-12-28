"use client";
import { usePathname } from "next/navigation";
import { backdropFor, HOME } from "../lib/backdrops.ts";

/** The section's photo behind the page, in its tint, and its accent under the section's tab and on its rules. */
export function Backdrop() {
  const path = usePathname();
  const b = backdropFor(path);
  const tab = b === HOME && path !== "/" ? null : b.tab;
  const underline = tab === null ? "" : `${tab === "/shows" ? ".sections .shows-menu summary" : `.sections>a[href="${tab}"]`}{box-shadow:inset 0 -2px 0 var(--tab)}`;
  return (
    <>
      {/* Built only from lib/backdrops.ts's constants; the path picks an entry and is never written into the CSS. */}
      <style dangerouslySetInnerHTML={{ __html: `:root{--tab:${b.accent}}${underline}` }} />
      <div className={b === HOME ? "backdrop" : "backdrop full"} aria-hidden="true"><img src={b.photo} alt="" /><div className="tint" style={{ background: b.tint }} /><div className="fade" /></div>
    </>
  );
}

/** Credits the photo behind the page, linked to where it is published. */
export function BackdropCredit() {
  const { credit } = backdropFor(usePathname());
  return <p className="wrap backdrop-credit">Photo behind this page: <a href={credit.href} rel="noreferrer">{credit.title}</a>, {credit.by}, {credit.license}.</p>;
}
