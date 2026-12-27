import type { CSSProperties } from "react";
import type { Show } from "../lib/db/record.ts";
import { SHOW_PAGES } from "../lib/shows.ts";
import { cameraAt, LAYERS, layerHref, STUDIOS } from "../lib/studios.ts";
import styles from "./ShowLineup.module.css";
import { FACES } from "./ShowPageView.tsx";
import { ShowStatus } from "./ShowStatus.tsx";
import { StudioBackdrop } from "./StudioBackdrop.tsx";

/** Where the still studio in a panel looks: the middle of the room. */
const STILL_CAMERA = 1600;

/** The /shows lineup: one panel a little shorter than the window for each show, in the lineup's order, over its studio. */
export function ShowLineup({ lineup }: { lineup: Show[] }) {
  return (
    <div className={styles.lineup}>
      <StudioBackdrop lineup={lineup.map((s) => s.id)} />
      {lineup.map((show) => {
        const copy = SHOW_PAGES[show.id];
        const studio = STUDIOS[show.id];
        if (!copy || !studio) throw new Error(`No show page or studio for "${show.id}": add it to SHOW_PAGES in lib/shows.ts and STUDIOS in lib/studios.ts`);
        return (
          <section key={show.id} data-lineup-panel={show.id} className={styles.panel} aria-labelledby={`lineup-${show.id}`} style={{ "--acc": studio.accent } as CSSProperties}>
            <svg className={styles.still} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              {cameraAt(STILL_CAMERA).map((x, i) => <image key={i} href={layerHref(show.id, i)} x={x} y={0} width={LAYERS[i]!.width} height={900} />)}
            </svg>
            <div className={styles.card}>
              <span className={`eyebrow ${styles.kicker}`}>{copy.kicker}</span>
              <h3 id={`lineup-${show.id}`} className={styles.wordmark}>
                {copy.wordmark.map((part, i) => <span key={part.text}>{i > 0 && " "}<span style={{ fontFamily: `${FACES[part.face]}, Georgia, serif` }}>{part.text}</span></span>)}
              </h3>
              <p className={styles.tagline}>{copy.tagline}</p>
              <p className={`mono ${styles.room}`}>{`Studio ${studio.num} · ${studio.room}`}</p>
              <ShowStatus show={show} />
              <a className={styles.open} href={`/shows/${show.id}`}>Open the show <span aria-hidden="true">→</span></a>
            </div>
          </section>
        );
      })}
    </div>
  );
}
