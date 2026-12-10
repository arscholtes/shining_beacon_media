import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { PREVIEW_COLORS, PreviewFrame } from "../../../components/PreviewFrame.tsx";
import { accessSettings } from "../../../lib/access.ts";
import { articlePage } from "../../../lib/db/article.ts";
import { PREVIEW_SIZE, articlePreview, clip, pictureKeeping } from "../../../lib/preview.ts";

export const alt = "The article's headline and one-line summary";
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

/** The picture a link to an article shows: its headline, its summary, and whose style an AI drafted it in. A published
 * article never changes, so the picture is kept as a decided roll call's is. */
export default async function ArticlePicture({ params }: { params: Promise<{ id: string }> }) {
  const article = await articlePage((await params).id);
  if (!article) notFound();
  const card = articlePreview(article);
  return new ImageResponse(
    (
      <PreviewFrame>
        <span style={{ fontSize: 20, letterSpacing: 3, color: PREVIEW_COLORS.link }}>{clip(card.kicker.toUpperCase(), 78)}</span>
        <span style={{ marginTop: 30, maxWidth: 1000, fontSize: 64, lineHeight: 1.1 }}>{clip(card.heading, 110)}</span>
        <span style={{ marginTop: 22, maxWidth: 1000, fontSize: 30, lineHeight: 1.25, color: PREVIEW_COLORS.muted }}>{clip(card.sub, 150)}</span>
      </PreviewFrame>
    ),
    { ...size, headers: { "Cache-Control": pictureKeeping(true, accessSettings().mode) } },
  );
}
