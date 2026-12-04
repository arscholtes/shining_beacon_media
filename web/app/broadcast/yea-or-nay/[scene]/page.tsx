import { notFound } from "next/navigation";
import { YonDesk, YonEnd, YonHost, YonOpen, YonThumb } from "../../../../components/broadcast/YeaOrNay.tsx";
import { frameScale, SCENES, type SceneName } from "../../../../lib/broadcast.ts";
import { episodeForBroadcast } from "../../../../lib/db/broadcast.ts";
import "../../broadcast.css";

type Props = { params: Promise<{ scene: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * One Yea or Nay scene, as OBS loads it: /broadcast/yea-or-nay/host?episode=yon-001&segment=Bill%20Breakdown&scale=2.
 * The host's name comes from BROADCAST_HOST_NAME; with none set, the scenes leave it out.
 */
export default async function BroadcastScene({ params, searchParams }: Props) {
  const { scene } = await params;
  const query = await searchParams;
  if (!(SCENES as readonly string[]).includes(scene)) notFound();
  const episode = await episodeForBroadcast(String(query.episode ?? ""));
  if (!episode) notFound();
  const segment = typeof query.segment === "string" ? query.segment : episode.segments[0]!;
  const host = process.env.BROADCAST_HOST_NAME || null;
  const drawn: Record<SceneName, React.ReactNode> = {
    open: <YonOpen episode={episode} />,
    host: <YonHost episode={episode} segment={segment} host={host} />,
    desk: <YonDesk episode={episode} segment={segment} host={host} />,
    end: <YonEnd episode={episode} host={host} />,
    thumb: <YonThumb episode={episode} />,
  };
  return <div className="broadcast" style={{ zoom: frameScale(query.scale) }}>{drawn[scene as SceneName]}</div>;
}
