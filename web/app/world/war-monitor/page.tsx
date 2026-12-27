import type { Metadata } from "next";
import { WarMonitorView } from "../../../components/WarMonitorView.tsx";
import { warPowersVotes } from "../../../lib/db/war-monitor.ts";

export const metadata: Metadata = { title: "War Monitor" };

/** The War Monitor: the canvas's WarMonitor board, with its votes read from the record through the war-powers topic. */
export default async function WarMonitorPage() {
  return <WarMonitorView votes={await warPowersVotes()} />;
}
