"use client";
import { useEffect, useRef, useState } from "react";
import { HOUSE_CHANNEL, HOUSE_SESSIONS } from "../lib/onair.ts";
import { loadYouTube, type Player } from "../lib/youtube.ts";
import styles from "./FloorScreen.module.css";

/** The House floor's newest session, from the House Clerk's own channel, in YouTube's own player with nothing over it. Nothing is asked of YouTube until a reader presses play. */
export function FloorScreen() {
  return (
    <section aria-labelledby="floor-screen-h" className="member-section">
      <div className="section-head"><h2 id="floor-screen-h">The House floor</h2></div>
      <Screen />
      <p className="small">The newest session on the <a href={HOUSE_CHANNEL} rel="noreferrer">House Clerk’s channel</a>, unedited. Video: Office of the Clerk.</p>
    </section>
  );
}

function Screen() {
  const [asked, setAsked] = useState(false), [failed, setFailed] = useState(false), place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!asked) return;
    let gone = false, made: Player | null = null;
    const fail = () => { setFailed(true); setAsked(false); };
    loadYouTube().then((youtube) => {
      if (gone) return;
      // The player takes the place of the element it is given, so it gets one React does not keep track of.
      made = new youtube.Player(place.current!.appendChild(document.createElement("div")), {
        width: "100%", height: "100%", playerVars: { listType: "playlist", list: HOUSE_SESSIONS, autoplay: 1, playsinline: 1, rel: 0, origin: window.location.origin },
        events: { onReady: () => {}, onStateChange: () => {}, onError: (e) => { console.error(`YouTube could not play the House floor: error ${e.data}`); fail(); } },
      });
    }, (error: Error) => { console.error(error); if (!gone) fail(); });
    return () => { gone = true; made?.destroy(); };
  }, [asked]);

  if (asked) return <div ref={place} className={styles.screen} />;
  return (
    <div className={`${styles.screen} ${styles.waiting}`}>
      <button type="button" className="button primary" onClick={() => { setFailed(false); setAsked(true); }}>Watch the newest session</button>
      {failed && <p role="alert">The video did not load here. <a href={HOUSE_CHANNEL} rel="noreferrer">Watch it on YouTube</a></p>}
    </div>
  );
}
