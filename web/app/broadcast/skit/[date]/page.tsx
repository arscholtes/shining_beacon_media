import { notFound } from "next/navigation";
import { SkitFilm } from "../../../../components/broadcast/SkitFilm.tsx";
import { filmsUpTo } from "../../../../lib/backstage.ts";
import { easternToday } from "../../../../lib/dates.ts";
import { stripOn } from "../../../../lib/db/backstage.ts";

/** One day's Backstage skit as a film, for our recorder: /broadcast/skit/2026-12-28. The public never sees one before its day. */
export default async function SkitScene({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) notFound();
  const strip = await stripOn(date, filmsUpTo(easternToday(), process.env.SKITS_AHEAD));
  if (!strip) notFound();
  return <SkitFilm strip={strip} />;
}
