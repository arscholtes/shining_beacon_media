import { ImageResponse } from "next/og";
import { PREVIEW_COLORS, PreviewFrame } from "../components/PreviewFrame.tsx";
import { chamberShape, hemicycle, MAP_WIDTH } from "../lib/floor.ts";
import { MARK_SRC } from "../lib/mark.ts";
import { SITE_LINE, SITE_NAME } from "../lib/nav.ts";
import { PREVIEW_SIZE } from "../lib/preview.ts";

export const alt = SITE_NAME;
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

const HOUSE_SEATS = 435;

/** The picture a link to the site shows, on the front page and on every page that draws none of its own. */
export default function SitePicture() {
  const { rows, seat } = chamberShape(HOUSE_SEATS);
  const scale = PREVIEW_SIZE.width / MAP_WIDTH;
  return new ImageResponse(
    (
      <PreviewFrame lockup={false}>
        {hemicycle(HOUSE_SEATS, rows, seat).map(({ x, y }, i) => (
          <div key={i} style={{ position: "absolute", left: x * scale, top: 450 + y * scale, width: seat * scale * 0.8, height: seat * scale * 0.8,
            borderRadius: 999, display: "flex", background: "#16224F" }} />
        ))}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 40 }}>
          <img src={MARK_SRC} width={132} height={132} alt="" />
          <span style={{ marginTop: 22, fontSize: 84 }}>{SITE_NAME}</span>
          <span style={{ marginTop: 14, fontSize: 30, color: PREVIEW_COLORS.muted }}>{SITE_LINE}</span>
          <span style={{ marginTop: 18, fontSize: 20, letterSpacing: 6, color: PREVIEW_COLORS.gold }}>E PLURIBUS UNUM</span>
        </div>
      </PreviewFrame>
    ),
    size,
  );
}
