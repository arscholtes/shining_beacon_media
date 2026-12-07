import { notFound } from "next/navigation";
import { YonDesk, YonDocument, YonEnd, YonHost, YonOpen, YonThumb } from "../../../../components/broadcast/YeaOrNay.tsx";
import { frameScale, SCENES, type SceneName } from "../../../../lib/broadcast.ts";
import { episodeForBroadcast, savedCopy, savedDocument } from "../../../../lib/db/broadcast.ts";
import { savedCopyResponse } from "../../../../lib/saved.ts";
import "../../broadcast.css";

type Props = { params: Promise<{ scene: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * One Yea or Nay scene, as OBS loads it: /broadcast/yea-or-nay/host?episode=yon-001&segment=Bill%20Breakdown&scale=2.
 * The host's name comes from BROADCAST_HOST_NAME; with none set, the scenes leave it out. The document scene shows the
 * segment's on-air document, our saved copy; it fails rather than show a copy that cannot go on air.
 */
export default async function BroadcastScene({ params, searchParams }: Props) {
  const { scene } = await params;
  const query = await searchParams;
  if (!(SCENES as readonly string[]).includes(scene)) notFound();
  const episode = await episodeForBroadcast(String(query.episode ?? ""));
  if (!episode) notFound();
  const segment = typeof query.segment === "string" ? query.segment : episode.segments[0]!;
  if (scene === "document") {
    const document = await savedDocument(episode.id, segment);
    if (!document) notFound();
    const copy = await savedCopyResponse(await savedCopy(document.fetchId));
    if (copy.status !== 200) throw new Error(`the saved copy of ${document.url} cannot go on air: ${await copy.text()}`);
    return <div className="broadcast"><YonDocument fetchId={document.fetchId} title={document.title} /></div>;
  }
  const host = process.env.BROADCAST_HOST_NAME || null;
  const drawn: Record<Exclude<SceneName, "document">, React.ReactNode> = {
    open: <YonOpen episode={episode} />,
    host: <YonHost episode={episode} segment={segment} host={host} />,
    desk: <YonDesk episode={episode} segment={segment} host={host} />,
    end: <YonEnd episode={episode} host={host} />,
    thumb: <YonThumb episode={episode} />,
  };
  return <div className="broadcast" style={{ zoom: frameScale(query.scale) }}>{drawn[scene as Exclude<SceneName, "document">]}</div>;
}
