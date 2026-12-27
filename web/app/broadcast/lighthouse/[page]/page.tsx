import { notFound } from "next/navigation";
import { LighthousePlayer } from "../../../../components/broadcast/LighthousePlayer.tsx";
import { frameScale } from "../../../../lib/broadcast.ts";
import { isPage } from "../../../../lib/lighthouse.ts";
import "../../../../components/lamp.css";
import "../../broadcast.css";
import "../lighthouse.css";

type Props = { params: Promise<{ page: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * One lighthouse scene, as OBS loads it: /broadcast/lighthouse/lamp-out?scale=2. It plays its move from the top when it
 * loads, so OBS reloads it each time its scene goes live; /broadcast/lighthouse/offline is the tower at rest, for good.
 */
export default async function LighthouseScene({ params, searchParams }: Props) {
  const { page } = await params;
  if (!isPage(page)) notFound();
  return <div className="broadcast" style={{ zoom: frameScale((await searchParams).scale) }}><LighthousePlayer page={page} /></div>;
}
