// What a link to the site shows when it is posted: each page's title and line, and the numbers its picture is drawn from.
import type { Metadata } from "next";
import type { AccessSettings } from "./access.ts";
import type { ArticleEntry } from "./db/article.ts";
import type { VotePage } from "./db/vote.ts";
import { chamberShape, hemicycle, MAP_HEIGHT, MAP_WIDTH } from "./floor.ts";
import { resultText } from "./member.ts";
import { SITE_NAME } from "./nav.ts";
import { rollLabel } from "./vote.ts";
import { WRITERS } from "./writers.ts";

export const PREVIEW_SIZE = { width: 1200, height: 630 };

// Where the half circle of seats sits in the picture: its left edge, its floor, and its width.
const CHAMBER = { left: 640, bottom: 560, width: 500 };
const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

export type PreviewSeat = { x: number; y: number; key: "yea" | "nay" | "none" };
export type VotePreview = {
  title: string; description: string; kicker: string; result: string;
  yea: number | null; nay: number | null;
  /** the picture's two lines: the bill and the question asked of it, or the question alone */
  heading: string; sub: string | null;
  /** a seat per member the record counts, left to right; empty where the source gives no totals */
  seats: PreviewSeat[]; seatSize: number;
};

/** @return [Metadata] the tags a link card reads, for a page with this title and line */
export function cardMetadata(title: string, description: string): Metadata {
  return {
    title, description,
    openGraph: { title, description, siteName: SITE_NAME, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

/**
 * @param decided [boolean] whether the vote's source has given a result; a source can still correct one, so a day and no longer
 * @param access [AccessSettings["mode"]] how the site is reached
 * @return [string] the Cache-Control for a roll call's picture: behind the password no shared cache may keep it, since
 *   a cache would hand it to someone who never gave the password
 */
export function pictureKeeping(decided: boolean, access: AccessSettings["mode"]): string {
  if (!decided) return "no-store";
  return `${access === "open" ? "public" : "private"}, max-age=86400`;
}

/** @return [PreviewSeat[]] the floor's half circle scaled into the picture, yeas from the left and nays from the right */
function chamberSeats(yea: number, nay: number, others: number): { seats: PreviewSeat[]; seatSize: number } {
  const count = yea + nay + others;
  const { rows, seat } = chamberShape(count);
  const scale = CHAMBER.width / MAP_WIDTH;
  const top = CHAMBER.bottom - MAP_HEIGHT * scale;
  const seats = hemicycle(count, rows, seat).map(({ x, y }, i): PreviewSeat => ({
    x: CHAMBER.left + x * scale, y: top + y * scale, key: i < yea ? "yea" : i >= count - nay ? "nay" : "none",
  }));
  return { seats, seatSize: seat * scale * 0.82 };
}

/** @return [VotePreview] a roll call's link card: its words from the source, its totals and seats from the record */
export function votePreview(vote: VotePage): VotePreview {
  const question = vote.question ?? vote.motion ?? "Roll call";
  const counted = vote.yea !== null && vote.nay !== null;
  const totals = counted ? `Yea ${vote.yea}, Nay ${vote.nay}` : null;
  const day = vote.date ? DAY.format(new Date(vote.date)) : null;
  return {
    title: vote.bill ? `${vote.bill.identifier}: ${question}` : question,
    description: [resultText(vote.result), totals, vote.chamber, day].filter(Boolean).join(" · "),
    kicker: rollLabel(vote).replace(/[ ·]+$/, ""), result: resultText(vote.result), yea: vote.yea, nay: vote.nay,
    heading: vote.bill ? [vote.bill.identifier, vote.bill.title].filter(Boolean).join(" · ") : question,
    sub: vote.bill ? question : null,
    ...(counted ? chamberSeats(vote.yea!, vote.nay!, (vote.present ?? 0) + (vote.notVoting ?? 0)) : { seats: [], seatSize: 0 }),
  };
}

/** @return the three lines of an article's link picture: whose style it is in, its headline and its summary */
export function articlePreview(article: Pick<ArticleEntry, "writer" | "headline" | "summary">): { kicker: string; heading: string; sub: string } {
  return { kicker: `Article · in the style of ${WRITERS[article.writer]}`, heading: article.headline, sub: article.summary };
}

/**
 * @param text [string] a line for a link picture
 * @param most [number] the most characters the line has room for
 * @return [string] the text, or as many of its whole words as fit followed by "…"; a first word longer than the room is cut
 */
export function clip(text: string, most: number): string {
  if (text.length <= most) return text;
  const room = text.slice(0, most - 1);
  const words = /[\s,;:.]/.test(text[most - 1]) || !room.includes(" ") ? room : room.slice(0, room.lastIndexOf(" "));
  return `${words.replace(/[\s,;:·-]+$/, "")}…`;
}

