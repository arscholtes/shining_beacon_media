import type { Metadata } from "next";
import { Sources } from "../../components/Sources.tsx";
import { WorldDeskView } from "../../components/WorldDeskView.tsx";
import { ambassadorVotes, armsResolutions, latestCongress, treatyVotes } from "../../lib/db/world.ts";

// The same for every reader: rendered once every ten minutes and served from the server's memory in between.
export const dynamic = "force-static";
export const revalidate = 600;

export const metadata: Metadata = { title: "World" };

/** How many of the Senate's latest treaty votes the desk lists. */
const TREATY_VOTES = 8;

/** The World desk: the canvas's World board, with its votes and resolutions read from the record. */
export default async function WorldPage() {
  const [congress, treaties] = await Promise.all([latestCongress(), treatyVotes(TREATY_VOTES)]);
  const [ambassadors, arms] = congress === null ? [[], []] : await Promise.all([ambassadorVotes(congress), armsResolutions(congress)]);
  const ids = [...treaties, ...ambassadors, ...arms].map((row) => row.sourceId);
  return <WorldDeskView congress={congress} treaties={treaties} ambassadors={ambassadors} arms={arms} sources={<Sources ids={ids} />} />;
}
