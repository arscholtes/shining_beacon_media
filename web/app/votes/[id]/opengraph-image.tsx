import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { PREVIEW_COLORS, PreviewFrame } from "../../../components/PreviewFrame.tsx";
import { votePage } from "../../../lib/db/vote.ts";
import { PREVIEW_SIZE, votePreview } from "../../../lib/preview.ts";

export const alt = "The roll call's result and count, with a seat for every member counted";
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

// A vote its source has given a result for is kept a day by whoever fetched it; a source can still correct one.
const DECIDED = "public, max-age=86400";
const clip = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);

/** The picture a link to a roll call shows: the source's result, the record's count, and the chamber by seat. It reads
 * the vote's one row and no member's, so a crawler fetching pictures asks the database for little. */
export default async function VotePicture({ params }: { params: Promise<{ id: string }> }) {
  const vote = await votePage((await params).id);
  if (!vote) notFound();
  const card = votePreview(vote);
  return new ImageResponse(
    (
      <PreviewFrame>
        {card.seats.map((s, i) => (
          <div key={i} style={{ position: "absolute", left: s.x, top: s.y, width: card.seatSize, height: card.seatSize, borderRadius: 999,
            display: "flex", background: PREVIEW_COLORS[s.key] }} />
        ))}
        <span style={{ fontSize: 20, letterSpacing: 3, color: PREVIEW_COLORS.link }}>{clip(card.kicker.toUpperCase(), 78)}</span>
        <span style={{ marginTop: 26, fontSize: 30, letterSpacing: 6, color: PREVIEW_COLORS.gold }}>{clip(card.result.toUpperCase(), 40)}</span>
        {card.yea !== null && card.nay !== null && (
          <div style={{ display: "flex", alignItems: "center", marginTop: 6, fontSize: 150, lineHeight: 1.05 }}>
            <span style={{ color: PREVIEW_COLORS.yeaText }}>{card.yea}</span>
            <span style={{ margin: "0 22px", fontSize: 90, color: PREVIEW_COLORS.none }}>–</span>
            <span style={{ color: PREVIEW_COLORS.nayText }}>{card.nay}</span>
          </div>
        )}
        <span style={{ marginTop: 14, maxWidth: 600, fontSize: 36, lineHeight: 1.15 }}>{clip(card.heading, 70)}</span>
        {card.sub && <span style={{ marginTop: 10, maxWidth: 600, fontSize: 24, color: PREVIEW_COLORS.muted }}>{clip(card.sub, 90)}</span>}
      </PreviewFrame>
    ),
    { ...size, headers: { "Cache-Control": vote.result ? DECIDED : "no-store" } },
  );
}
