import type { Metadata } from "next";
import { WarMonitorView } from "../../../components/WarMonitorView.tsx";
import { happeningNow, warPowersVotes } from "../../../lib/db/war-monitor.ts";

export const metadata: Metadata = { title: "War Monitor" };

/** The War Monitor: where U.S. forces are in hostilities now, then the canvas's WarMonitor board with its votes read from the
 * record through the war-powers topic. */
export default async function WarMonitorPage() {
  const [votes, now] = await Promise.all([warPowersVotes(), happeningNow()]);
  return <WarMonitorView votes={votes} now={now} asOf={Date.now()} />;
}
