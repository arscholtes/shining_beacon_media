import { Barlow_Condensed, Besley, Cinzel, Marcellus, Old_Standard_TT, Pinyon_Script } from "next/font/google";
import { notFound } from "next/navigation";
import { ShowPageView, type Signature } from "../../../components/ShowPageView.tsx";
import { easternToday } from "../../../lib/dates.ts";
import { bench } from "../../../lib/db/courts.ts";
import { episodes, rollCalls, rundown } from "../../../lib/db/onair.ts";
import { shows } from "../../../lib/db/record.ts";
import { DIVISION } from "../../../lib/shows.ts";

// The shows' display faces beyond the site's own; not preloaded, so a page fetches only the face its wordmark uses.
const barlow = Barlow_Condensed({ weight: "700", subsets: ["latin"], variable: "--font-barlow", preload: false });
const pinyon = Pinyon_Script({ weight: "400", subsets: ["latin"], variable: "--font-pinyon", preload: false });
const cinzel = Cinzel({ weight: "600", subsets: ["latin"], variable: "--font-cinzel", preload: false });
const besley = Besley({ weight: "800", subsets: ["latin"], variable: "--font-besley", preload: false });
const marcellus = Marcellus({ weight: "400", subsets: ["latin"], variable: "--font-marcellus", preload: false });
const oldStandard = Old_Standard_TT({ weight: "400", subsets: ["latin"], variable: "--font-old-standard", preload: false });
const FONTS = [barlow, pinyon, cinzel, besley, marcellus, oldStandard].map((f) => f.variable).join(" ");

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
  const [segments, published, signature] = await Promise.all([rundown(show.id), episodes(show.name), signatureFor(show.id)]);
  return <ShowPageView show={show} lineup={lineup} rundown={segments} episodes={published} signature={signature} fonts={FONTS} />;
}
