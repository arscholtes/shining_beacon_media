"use client";
import { useEffect, useRef, useState } from "react";
import type { Episode } from "../lib/db/onair.ts";
import { afterPlayer, NOTHING, stage } from "../lib/stage.ts";
import { loadYouTube, type Player } from "../lib/youtube.ts";
import styles from "./StudioStretch.module.css";
import { useStage } from "./useStage.ts";
import { thumbnail } from "./VideoCard.tsx";

/**
 * The studio's big screen: our picture of the episode until a reader presses play, then YouTube's own player with nothing over
 * it. The studio is behind the page, so the crew can never cross in front of the player.
 */
export function StudioScreen({ episode, youtubeId }: { episode: Episode; youtubeId: string }) {
  const [asked, setAsked] = useState(false), [failed, setFailed] = useState(false);
  const place = useRef<HTMLDivElement>(null), player = useRef<Player | null>(null);
  const { on } = useStage();

  useEffect(() => {
    if (!asked) return;
    let gone = false, made: Player | null = null;
    const fail = () => { setFailed(true); setAsked(false); };
    loadYouTube().then((youtube) => {
      if (gone) return;
      // The player takes the place of the element it is given, so it gets one React does not keep track of.
      const spot = place.current!.appendChild(document.createElement("div"));
      made = new youtube.Player(spot, {
        videoId: youtubeId, width: "100%", height: "100%", playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          onReady: (e) => { player.current = e.target; if (stage.get().on === "skit") e.target.pauseVideo(); },
          onStateChange: (e) => stage.set(afterPlayer(stage.get(), e.data)),
          onError: (e) => { console.error(`YouTube could not play ${youtubeId}: error ${e.data}`); fail(); },
        },
      });
    }, (error: Error) => { console.error(error); if (!gone) fail(); });
    return () => { gone = true; player.current = null; made?.destroy(); if (stage.get().on === "episode") stage.set(NOTHING); };
  }, [asked, youtubeId]);

  useEffect(() => { if (on === "skit") player.current?.pauseVideo(); }, [on]);

  if (asked) return <div ref={place} className={styles.screen} />;
  return (
    <div className={styles.screen}>
      <button type="button" className={styles.press} aria-label={`Play ${episode.title}`} onClick={() => { setFailed(false); setAsked(true); }}>
        <img {...thumbnail(youtubeId)} sizes="(max-width: 900px) 100vw, 860px" alt="" referrerPolicy="no-referrer" />
        <span className={styles.play} aria-hidden="true" />
      </button>
      {failed && <p role="alert" className={styles.failed}>The video did not load here. <a href={`https://www.youtube.com/watch?v=${youtubeId}`} rel="noreferrer">Watch it on YouTube</a></p>}
    </div>
  );
}
