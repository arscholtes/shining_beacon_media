import { ImageResponse } from "next/og";
import { MARK_SRC } from "../lib/mark.ts";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

/** The site's mark, for the browser's tab. */
export default function Icon() {
  return new ImageResponse(<img src={MARK_SRC} width={64} height={64} alt="" />, size);
}
