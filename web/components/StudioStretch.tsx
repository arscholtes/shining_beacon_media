"use client";
import type { Strip } from "../lib/backstage.ts";
import { peopleIn } from "../lib/crew.ts";
import type { Episode } from "../lib/db/onair.ts";
import { type skitsOf, stage } from "../lib/stage.ts";
import { markHref } from "../lib/studios.ts";
import { StudioScreen } from "./StudioScreen.tsx";
import styles from "./StudioStretch.module.css";
import { stopSkit, takeKeyboard, useStage } from "./useStage.ts";
import { DATE, EDITIONS } from "./VideoCard.tsx";

const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });

type Props = {
  showId: string; showName: string;
  /** today in Eastern time, YYYY-MM-DD */
  today: string;
  /** today's strip, whichever studio it is in */
  strip: Strip | null;
  /** the show's latest episode, which is on the screen */
  episode: Episode | null;
  skits: ReturnType<typeof skitsOf>;
};

/** Plays skits, with the studio brought to fill the window so the crew stand where the page expects them. */
function play(strips: Strip[], pressed: HTMLElement) {
  pressed.closest("[data-stretch]")!.scrollIntoView({ behavior: "smooth" });
  stage.set({ on: "skit", strips, at: 0 });
}

/**
 * The studio on a show's page, one window of it: the latest episode on the big screen, who is on set, and buttons that play the
 * show's skits. The crew are in the studio behind (StudioCrew looks for data-stretch); a skit clears the screen out of their way.
 */
export function StudioStretch({ showId, showName, today, strip, episode, skits }: Props) {
  const { on } = useStage();
  const watch = episode?.youtubeId ? { href: `https://www.youtube.com/watch?v=${episode.youtubeId}`, label: "Like or comment on YouTube" } : episode?.url ? { href: episode.url, label: "Watch" } : null;
  return (
    <section id="latest" aria-labelledby="latest-h" className={styles.stretch} data-stretch data-stage={on}>
      <div className={styles.top}>
        <div className={styles.bar}>
          <h2 id="latest-h">{episode ? episode.title : `${showName}’s studio`}</h2>
          {episode?.dek && <p>{episode.dek}</p>}
          {episode && (
            <p className={styles.meta}>
              {episode.edition && <span>{EDITIONS[episode.edition]}</span>}
              {episode.published && <span>{DATE.format(new Date(episode.published))}</span>}
              {episode.sources > 0 && <span>{`Sources: ${episode.sources} ${episode.sources === 1 ? "document" : "documents"}`}</span>}
              {watch && <a href={watch.href} rel="noreferrer">{watch.label}</a>}
            </p>
          )}
          <p className={styles.line}>
            <span>{`On set today: ${LIST.format(peopleIn(showId, today, strip))}`}</span>{" "}
            {strip?.showId === showId && <a href="/backstage">Read today’s strip</a>}
          </p>
        </div>
        {skits.length > 0 && (
          <div className={styles.skits}>
            {on === "skit"
              ? <button type="button" ref={takeKeyboard} onClick={(e) => stopSkit(e.currentTarget.parentElement!)}>Stop the skit</button>
              : skits.map((s) => <button key={s.label} type="button" onClick={(e) => play(s.strips, e.currentTarget)}>{s.label}</button>)}
          </div>
        )}
      </div>
      <div className={styles.set}>
        {episode?.youtubeId
          ? <StudioScreen episode={episode} youtubeId={episode.youtubeId} />
          : (
            <div className={`${styles.screen} ${styles.sign}`}>
              <img src={markHref(showId)} alt="" loading="lazy" />
              {!episode && <p>{`No episode of ${showName} is published yet.`}</p>}
              {episode && watch && <a href={watch.href} className="button primary" rel="noreferrer">{watch.label}</a>}
            </div>
          )}
        <span className={styles.onair} aria-hidden="true">On air</span>
      </div>
    </section>
  );
}
