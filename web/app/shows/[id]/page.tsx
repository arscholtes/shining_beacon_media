import { notFound } from "next/navigation";
import { ShowPageView, type Signature } from "../../../components/ShowPageView.tsx";
import { mondayOf } from "../../../lib/calendar.ts";
import { easternToday } from "../../../lib/dates.ts";
import { soFar, stripsIn, stripsOfWeek } from "../../../lib/db/backstage.ts";
import { bench } from "../../../lib/db/courts.ts";
import { episodes, rollCalls, rundown } from "../../../lib/db/onair.ts";
import { shows } from "../../../lib/db/record.ts";
import { DIVISION } from "../../../lib/shows.ts";
import { SHOW_FONTS } from "../fonts.ts";

/** @return [Promise<Signature>] what the show's signature segment draws from the record */
async function signatureFor(showId: string): Promise<Signature> {
  if (showId === "among-nations") return { kind: "war-monitor" };
  if (showId === "in-congress-assembled") return { kind: "division", votes: await rollCalls(DIVISION.map((d) => d.id)) };
  if (showId === "so-ordered") return { kind: "bench", justices: await bench(easternToday()) };
  return { kind: "link" };
}

/** A show's page, built from its show board: what it covers, its rundown and episodes, and its signature segment. */
export default async function ShowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lineup = await shows();
  const show = lineup.find((s) => s.id === id);
  if (!show) notFound();
  const today = easternToday();
  const [segments, published, signature, strips, story, words] = await Promise.all([
    rundown(show.id), episodes(show.name), signatureFor(show.id), stripsOfWeek(mondayOf(today), today), stripsIn(show.id, today), soFar(show.id, today),
  ]);
  return <ShowPageView show={show} lineup={lineup} rundown={segments} episodes={published} signature={signature} fonts={SHOW_FONTS} week={strips} story={story} soFar={words} today={today} />;
}
