import type { Strip } from "../lib/backstage.ts";
import { peopleIn } from "../lib/crew.ts";
import { STUDIOS } from "../lib/studios.ts";
import styles from "./StudioStretch.module.css";

const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });

/**
 * A clear view of the studio behind a show's page: one window with nothing over it but who is in today. The day's strip plays
 * while a reader is here (StudioCrew looks for data-stretch).
 * @param today [string] today in Eastern time, YYYY-MM-DD
 */
export function StudioStretch({ showId, today, strip }: { showId: string; today: string; strip: Strip | null }) {
  return (
    <div className={styles.stretch} data-stretch>
      <p className={styles.line}>
        <span>{`In Studio ${STUDIOS[showId]!.num} today: ${LIST.format(peopleIn(showId, today, strip))}`}</span>{" "}
        {strip?.showId === showId && <a href="/backstage">Read today’s strip</a>}
      </p>
    </div>
  );
}
