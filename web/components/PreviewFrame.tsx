import type { ReactNode } from "react";
import { MARK_SRC } from "../lib/mark.ts";
import { PREVIEW_SIZE } from "../lib/preview.ts";

export const PREVIEW_COLORS = {
  ink: "#070B16", text: "#E8ECF7", muted: "#9AA6C3", gold: "#E8D9A8", link: "#9DB2FF",
  yea: "#4F7BFF", nay: "#F28C38", none: "#3A4462", yeaText: "#9DB2FF", nayText: "#F6A867",
};

/** The ground every link picture shares: the site's dark field, its glow, the mark and the name; `lockup` false leaves those to a picture that is about the site itself. The image drawer lays
 * out with flex only, so every box that holds more than one thing says so. */
export function PreviewFrame({ children, lockup = true }: { children: ReactNode; lockup?: boolean }) {
  return (
    <div style={{ ...PREVIEW_SIZE, display: "flex", flexDirection: "column", position: "relative", background: PREVIEW_COLORS.ink,
      color: PREVIEW_COLORS.text, padding: "48px 64px" }}>
      <div style={{ position: "absolute", top: 0, left: 0, ...PREVIEW_SIZE, display: "flex",
        backgroundImage: "radial-gradient(circle at 100% 0%, rgba(46,91,255,0.32) 0%, rgba(46,91,255,0) 62%)" }} />
      <div style={{ position: "absolute", top: 0, left: 0, width: PREVIEW_SIZE.width, height: 6, display: "flex", background: PREVIEW_COLORS.gold }} />
      {children}
      {lockup && (
        <div style={{ position: "absolute", left: 64, bottom: 40, display: "flex", alignItems: "center" }}>
          <img src={MARK_SRC} width={52} height={52} alt="" />
          <span style={{ marginLeft: 14, fontSize: 30 }}>Shining Beacon</span>
          <span style={{ marginLeft: 14, fontSize: 18, letterSpacing: 4, color: PREVIEW_COLORS.gold }}>MEDIA · E PLURIBUS UNUM</span>
        </div>
      )}
    </div>
  );
}
