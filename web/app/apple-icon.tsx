import { ImageResponse } from "next/og";
import { MARK_SRC } from "../lib/mark.ts";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The site's mark, for a phone's home screen. */
export default function AppleIcon() {
  return new ImageResponse(<img src={MARK_SRC} width={180} height={180} alt="" />, size);
}
