"use client";
// The War Monitor's globe, the canvas's WarMonitor board drawn in CSS 3D: the eight places of the 2025 report as dots
// that the globe turns to in turn, the list a reader picks from, and the place on the desk with the report's words for
// it. It turns every six seconds until a reader picks a place or pauses it, and never under prefers-reduced-motion.
// Everything the globe shows is also in the list and on the desk as text, so the drawing itself is hidden from
// screen readers.
import { useEffect, useState } from "react";
import land from "../lib/war-monitor-land.json";
import { AUTHORITIES, PLACES, REPORT, turnTo } from "../lib/war-monitor.ts";
import styles from "./WarGlobe.module.css";

const R = 250;
const SIZE = 620;
const LEAN = 13;
const DWELL_MS = 6000;
const MERIDIANS = [0, 30, 60, 90, 120, 150];
const PARALLELS = [60, 30, 0, -30, -60];

/** @return [number] how far above the globe's middle the place in front sits, given the globe's lean and perspective */
function riseOf(lat: number): number {
  const th = ((lat - LEAN) * Math.PI) / 180;
  return (R * Math.sin(th) * 5) / (5 - Math.cos(th));
}

/** @return [JSX.Element] the globe, the list of the eight places and the place on the desk */
export function WarGlobe() {
  const [sel, setSel] = useState(0);
  const [rot, setRot] = useState(-PLACES[0]!.globe.lon);
  const [touring, setTouring] = useState(true);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const go = (i: number) => {
    const next = ((i % PLACES.length) + PLACES.length) % PLACES.length;
    setSel(next);
    setRot((r) => turnTo(r, PLACES[next]!.globe.lon));
  };

  useEffect(() => {
    if (!touring || still) return;
    const timer = setTimeout(() => go(sel + 1), DWELL_MS);
    return () => clearTimeout(timer);
  }, [touring, still, sel]);

  const pick = (i: number) => { setTouring(false); go(i); };
  const cur = PLACES[sel]!;
  const auth = AUTHORITIES[cur.authority];

  return (
    <div className={styles.station}>
      <section aria-labelledby="wm-places" className={styles.panel}>
        <div className={styles.panelHead}>
          <h2 id="wm-places">Hot spots</h2>
          <span>2025 report · {PLACES.length}</span>
        </div>
        <ul className={styles.list}>
          {PLACES.map((p, i) => (
            <li key={p.id}>
              <button type="button" className={styles.place} aria-pressed={i === sel} onClick={() => pick(i)}>
                <span aria-hidden="true" className={styles.placeDot} />
                <span className={styles.code}>{p.code}</span>
                <span className={styles.placeName}>{p.name}</span>
                <span className={styles.chip} data-authority={p.authority}>{AUTHORITIES[p.authority].label}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className={styles.aside}>The same sentence of the report says U.S. forces also assisted in the defense of Israel. It lists that apart from the eight.</p>
      </section>

      <div className={styles.globeArea}>
        <div className={styles.fit}>
          <div aria-hidden="true" className={styles.stage} style={{ width: SIZE, height: SIZE }}>
            <span className={`${styles.ring} ${styles.ringTicks}`} />
            <span className={`${styles.ring} ${styles.ringDash}`} />
            <span className={`${styles.ring} ${styles.ringSweep}`} />
            <span className={styles.axisV} />
            <span className={styles.axisH} />
            <div className={styles.space}>
              <div className={styles.glow} />
              <div className={styles.origin}>
                <div className={styles.origin} style={{ transform: `rotateX(-${LEAN}deg)` }}>
                  <div className={`${styles.origin} ${styles.turn}`} style={{ transform: `rotateY(${rot}deg)` }}>
                    {MERIDIANS.map((m) => <i key={`m${m}`} className={styles.line} style={{ left: -R, top: -R, width: 2 * R, height: 2 * R, transform: `rotateY(${m}deg)` }} />)}
                    {PARALLELS.map((p) => {
                      const r = R * Math.cos((p * Math.PI) / 180);
                      return <i key={`p${p}`} className={styles.line} style={{ left: -r, top: -r, width: 2 * r, height: 2 * r, transform: `translateY(${-R * Math.sin((p * Math.PI) / 180)}px) rotateX(90deg)` }} />;
                    })}
                    {land.dots.map(([lat, lon], i) => <i key={i} className={styles.land} style={{ transform: `rotateY(${lon}deg) rotateX(${lat}deg) translateZ(${R}px)` }} />)}
                    {PLACES.map((p, i) => (
                      <span key={p.id} className={styles.mark} data-on={i === sel}
                        style={{ transform: `rotateY(${p.globe.lon}deg) rotateX(${p.globe.lat}deg) translateZ(${R + 2}px)` }}>
                        <span className={styles.heat} />
                        <span className={styles.ping} style={{ animationDelay: `${(i * 0.27).toFixed(2)}s` }} />
                        {p.zone && <span className={styles.zone} />}
                        <span className={styles.core} />
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.bubbleAt} style={{ top: SIZE / 2 - riseOf(cur.globe.lat) }}>
              <div key={cur.id} className={styles.bubble}>
                <span>On the desk</span>
                <strong>{cur.name}</strong>
                <span>{auth.label}</span>
              </div>
            </div>
          </div>
        </div>
        <div className={styles.controls}>
          <button type="button" className={styles.ctrl} aria-label="The place before this one" onClick={() => pick(sel - 1)}>←</button>
          <span aria-live={touring && !still ? "off" : "polite"} className={styles.position}>{cur.code} · {cur.name} · {sel + 1} of {PLACES.length}</span>
          <button type="button" className={styles.ctrl} aria-label="The next place" onClick={() => pick(sel + 1)}>→</button>
          {!still && (
            <button type="button" className={styles.tour} aria-pressed={touring} onClick={() => setTouring((t) => !t)}>
              {touring ? "Pause the tour" : "Play the tour"}
            </button>
          )}
        </div>
      </div>

      <section aria-labelledby="wm-desk" className={`${styles.panel} ${styles.desk}`}>
        <div className={styles.panelHead}>
          <h2 id="wm-desk">On the desk now</h2>
          <span>{cur.code}</span>
        </div>
        <p className={styles.deskName}>{cur.name}</p>
        <div className={styles.deskAuth}>
          <span className={styles.kicker}>Authority the report cites</span>
          <span className={styles.chip} data-authority={cur.authority}>{auth.label}</span>
          <p>{auth.note}</p>
        </div>
        <blockquote className={styles.quote}>
          <p>“{cur.quote}”</p>
          <footer><a href={REPORT.url} rel="noreferrer">The report, page {cur.page}</a></footer>
        </blockquote>
      </section>
    </div>
  );
}
