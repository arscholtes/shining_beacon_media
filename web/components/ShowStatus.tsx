import type { Show } from "../lib/db/record.ts";

/** What the lineup says about a show beside its name: "In development · coming soon" until an episode is published. */
export function ShowStatus({ show }: { show: Show }) {
  return show.published ? null : <span className="mono small">In development · coming soon</span>;
}
