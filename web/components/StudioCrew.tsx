"use client";
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type Line, sayMs, type Strip } from "../lib/backstage.ts";
import { cameraTime } from "../lib/camera.ts";
import { type Figure, MIDDLE, nextAcross, type Person as Crew, pickVisit, tag, type Visit } from "../lib/crew.ts";
import { easternToday } from "../lib/dates.ts";
import { nextStrip, NOTHING, stage, whileSeen } from "../lib/stage.ts";
import { type Look, MOVING, RIG_SPOT, STUDIOS, TRANSITION_MS, WALK } from "../lib/studios.ts";
import "./lamp.css";
import styles from "./StudioBackdrop.module.css";
import { useStage } from "./useStage.ts";

const FLOOR = 5856;
const pct = (x: number) => `${(x / FLOOR) * 100}%`;
/** A floor-layer unit per vh: the layer is 900 units tall and fills the window's height. */
const UNITS_PER_VH = 9;

export type Walker = { id: number; from: number; ltr: boolean; person: Crew };

type Arm = string;
/** A standing person facing the viewer, feet at y=318, centred on cx; arms are point lists from each shoulder. */
function Person({ cx, c, armL, armR, headset = false, legs = true }: { cx: number; c: Look; armL?: Arm; armR?: Arm; headset?: boolean; legs?: boolean }) {
  const arm = (pts: Arm) => {
    const [hx, hy] = pts.split(" ").pop()!.split(",");
    return <><polyline points={pts} fill="none" stroke={c.shirt} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" /><circle cx={hx} cy={hy} r="6.5" fill={c.skin} /></>;
  };
  return (
    <g>
      {legs && <>
        <rect x={cx - 14} y="250" width="11" height="62" rx="5" fill={c.pants} /><ellipse cx={cx - 9} cy="314" rx="10" ry="5" fill="#141826" />
        <rect x={cx + 3} y="250" width="11" height="62" rx="5" fill={c.pants} /><ellipse cx={cx + 9} cy="314" rx="10" ry="5" fill="#141826" />
      </>}
      <rect x={cx - 22} y="175" width="44" height="82" rx="16" fill={c.shirt} />
      <circle cx={cx} cy="150" r="20" fill={c.skin} />
      <path d={`M${cx - 20} 148 a20 20 0 0 1 40 0 q-6 -11 -20 -10 q-14 -1 -20 10z`} fill={c.hair} />
      {headset && <><path d={`M${cx - 21} 150 a21 21 0 0 1 42 0`} fill="none" stroke="#1B2138" strokeWidth="4" /><rect x={cx - 25} y="144" width="7" height="14" rx="3" fill="#1B2138" />
        <path d={`M${cx - 22} 156 q4 12 16 12`} fill="none" stroke="#1B2138" strokeWidth="3" /></>}
      {armL && arm(armL)}{armR && arm(armR)}
    </g>
  );
}

const origin = (x: number, y: number): CSSProperties => ({ transformOrigin: `${x}px ${y}px` });

function Camera({ c }: { c: Look }) {
  return (
    <svg viewBox="0 0 260 320">
      <g className={styles.panHead} style={origin(121, 232)}>
        <rect x="114" y="232" width="14" height="78" fill="#2A3150" /><path d="M86 318 L156 318 L146 300 L96 300Z" fill="#1B2138" />
        <rect x="84" y="168" width="100" height="62" rx="9" fill="#323A5C" /><rect x="52" y="182" width="36" height="36" rx="6" fill="#1B2138" />
        <circle cx="56" cy="200" r="13" fill="#0B0F1F" stroke="#5A6C9E" strokeWidth="3" /><rect x="146" y="148" width="36" height="22" rx="3" fill="#1B2138" />
        <circle className={styles.tally} cx="172" cy="161" r="4.5" fill="#E5484D" /><line x1="184" y1="206" x2="214" y2="232" stroke="#1B2138" strokeWidth="5" strokeLinecap="round" />
      </g>
      <Person cx={222} c={c} armL="204,190 196,214 212,230" armR="240,190 236,214 218,232" />
    </svg>
  );
}

/** The floor director, giving a cue, with a lit headset mic. */
function Director({ c }: { c: Look }) {
  return (
    <svg viewBox="0 0 240 320">
      <Person cx={120} c={c} headset armR="138,190 150,214 132,226" />
      <rect x="120" y="206" width="30" height="38" rx="3" fill="#D8D2BE" transform="rotate(-8 135 225)" /><rect x="128" y="203" width="14" height="6" rx="2" fill="#6B6F7E" />
      <g className={styles.cue} style={origin(102, 190)}>
        <polyline points="102,190 80,164 74,132" fill="none" stroke={c.shirt} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" /><circle cx="74" cy="130" r="6.5" fill={c.skin} />
      </g>
      <circle className={styles.mic} cx="108" cy="168" r="3.2" fill="#E5484D" />
    </svg>
  );
}

function Boom({ c }: { c: Look }) {
  return (
    <svg viewBox="0 0 260 320">
      <Person cx={170} c={c} headset armL="152,190 140,160 150,128" armR="188,190 196,160 186,128" />
      <g className={styles.drift} style={origin(168, 128)}>
        <line x1="196" y1="140" x2="12" y2="30" stroke="#8C93A8" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="10" cy="30" rx="26" ry="12" fill="#6F7486" /><ellipse cx="10" cy="30" rx="26" ry="12" fill="none" stroke="#9AA0B2" strokeWidth="2" strokeDasharray="3 4" />
      </g>
    </svg>
  );
}

function Ladder({ c }: { c: Look }) {
  return (
    <svg viewBox="0 0 240 320">
      <g stroke="#8C93A8" strokeWidth="6" strokeLinecap="round"><line x1="70" y1="318" x2="112" y2="150" /><line x1="160" y1="318" x2="118" y2="150" />
        <line x1="80" y1="276" x2="150" y2="276" /><line x1="88" y1="238" x2="141" y2="238" /><line x1="96" y1="200" x2="133" y2="200" /></g>
      <g transform="translate(0,-122)">
        <Person cx={115} c={c} armL="97,190 92,214 96,232" />
        <g className={styles.adjust}>
          <polyline points="133,190 152,156 166,126" fill="none" stroke={c.shirt} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" /><circle cx="167" cy="124" r="6.5" fill={c.skin} />
          <g transform="rotate(24 184 110)"><rect x="166" y="96" width="44" height="30" rx="6" fill="#2A3150" /><rect x="204" y="100" width="8" height="22" rx="2" fill="#FFE9B0" /></g>
        </g>
      </g>
    </svg>
  );
}

function Producer({ c }: { c: Look }) {
  const screen = useId();
  return (
    <svg viewBox="0 0 260 320">
      <Person cx={124} c={c} legs={false} armL="106,190 112,222 132,232" armR="142,190 150,220 160,232" />
      <g className={styles.type}><circle cx="132" cy="232" r="6.5" fill={c.skin} /><circle cx="160" cy="232" r="6.5" fill={c.skin} /></g>
      <rect x="30" y="236" width="200" height="12" rx="3" fill="#3B4466" /><rect x="44" y="248" width="8" height="70" fill="#2A3150" /><rect x="208" y="248" width="8" height="70" fill="#2A3150" />
      <rect x="168" y="176" width="64" height="48" rx="4" fill="#141A30" stroke="#3B4466" strokeWidth="3" /><rect x="196" y="224" width="8" height="12" fill="#3B4466" />
      <clipPath id={screen}><rect x="173" y="181" width="54" height="38" /></clipPath>
      <g clipPath={`url(#${screen})`}><g className={styles.scroll} fill="#9DB2FF" opacity=".75">
        {Array.from({ length: 8 }, (_, i) => <rect key={i} x="177" y={185 + i * 6} width={20 + ((i * 13) % 26)} height="2.5" rx="1" />)}
      </g></g>
      <path d="M70 226 h16 v12 h-16z" fill="#E8ECF7" /><path d="M76 222 q-3 -6 2 -10 M81 222 q3 -6 -2 -10" stroke="#C3CCE2" strokeWidth="1.5" fill="none" className={styles.steam} />
    </svg>
  );
}

/** Head and shoulders, for a video call. */
export function Portrait({ look }: { look: Look }) {
  return <svg viewBox="76 118 88 70"><Person cx={120} c={look} headset legs={false} /></svg>;
}

/** Someone crossing the floor with a cable, drawn from the side, facing the way they walk. */
function WalkerFigure({ c, ltr }: { c: Look; ltr: boolean }) {
  const leg = (back: boolean) => (
    <g className={`${styles.thigh} ${back ? styles.back : ""}`} style={origin(120, 252)} opacity={back ? 0.8 : undefined}>
      <rect x="114" y="248" width="12" height="40" rx="6" fill={c.pants} />
      <g className={styles.shin} style={origin(120, 286)}><rect x="114.5" y="284" width="11" height="32" rx="5" fill={c.pants} /><path d="M114 311 h20 a4 4 0 0 1 0 8 h-20z" fill="#141826" /></g>
    </g>
  );
  const arm = (back: boolean) => (
    <g className={`${styles.arm} ${back ? styles.back : ""}`} style={origin(122, 188)} opacity={back ? 0.72 : undefined}>
      <rect x="116" y="184" width="11" height="34" rx="5.5" fill={c.shirt} />
      <rect x="116.5" y="212" width="10" height="24" rx="5" fill={c.shirt} transform="rotate(-14 121 214)" /><circle cx="124" cy="238" r="6" fill={c.skin} />
    </g>
  );
  return (
    <svg viewBox="0 0 240 320" style={ltr ? undefined : { transform: "scaleX(-1)" }}>
      <g className={styles.body}>
        {arm(true)}{leg(true)}
        <rect x="105" y="174" width="32" height="82" rx="13" fill={c.shirt} />
        <ellipse cx="110" cy="214" rx="13" ry="25" fill="none" stroke="#2B2F3A" strokeWidth="5" transform="rotate(18 110 214)" />
        {leg(false)}
        <rect x="117" y="160" width="12" height="16" fill={c.skin} /><circle cx="124" cy="150" r="19" fill={c.skin} /><circle cx="142" cy="153" r="4" fill={c.skin} />
        <path d="M105 150 a19 19 0 0 1 36 -8 q-12 -4 -20 2 q-6 6 -8 16 q-6 -2 -8 -10z" fill={c.hair} />
        {arm(false)}
      </g>
    </svg>
  );
}

/** Among Nations' desk computer, with a document open: two pages of ruled lines, the near one scrolling as it is read. */
export function Rig() {
  const id = useId();
  const page = (x: number, lines: number[]) => (
    <g>
      <rect x={x} y="56" width="66" height="150" rx="2" fill="#EEF1F8" />
      <rect x={x + 16} y="63" width="34" height="4" rx="1" fill="#4A5578" />
      {lines.map((w, i) => <rect key={i} x={x + 8} y={74 + i * 7} width={w} height="2.6" rx="1" fill="#9AA6C3" />)}
    </g>
  );
  return (
    <svg viewBox="0 0 220 250">
      <defs><clipPath id={`${id}scr`}><rect x="32" y="50" width="156" height="96" rx="2" /></clipPath></defs>
      <rect x="10" y="168" width="200" height="12" rx="3" fill="#3B4466" /><rect x="22" y="180" width="8" height="70" fill="#2A3150" /><rect x="190" y="180" width="8" height="70" fill="#2A3150" />
      <rect x="96" y="150" width="28" height="18" fill="#3B4466" /><rect x="26" y="44" width="168" height="108" rx="6" fill="#10152A" stroke="#3B4466" strokeWidth="3" />
      <g clipPath={`url(#${id}scr)`} data-screen="document">
        <rect x="32" y="50" width="156" height="96" fill="#1A2340" />
        {page(40, [50, 46, 50, 32, 0, 50, 48, 44, 50, 26])}
        <g className={styles.read}>{page(114, [50, 44, 50, 50, 38, 0, 50, 46, 50, 30, 0, 50, 48, 50, 42, 50, 24])}</g>
      </g>
      <rect x="80" y="182" width="60" height="6" rx="2" fill="#2A3150" />
    </svg>
  );
}

/** The one who works at the desk computer, standing at its side with a hand on the desk. */
function Desk({ c }: { c: Look }) {
  return <svg viewBox="0 0 240 320"><Person cx={120} c={c} headset armL="102,190 84,212 66,226" armR="138,190 146,214 142,234" /></svg>;
}

const DRAW: Record<Exclude<Figure, "walker">, (p: { c: Look }) => ReactNode> = { camera: Camera, director: Director, boom: Boom, ladder: Ladder, producer: Producer, desk: Desk };

/** One of the crew at their work. */
export function CrewFigure({ person }: { person: Crew }) {
  if (person.figure === "walker") return <WalkerFigure c={person.look} ltr />;
  const Draw = DRAW[person.figure];
  return <Draw c={person.look} />;
}

/** becs's lamp, listening. Its size follows the font size it is given. */
export function Lamp() {
  return (
    <span className="ca ca-listen ca-sm" role="img" aria-label="Becs, the host">
      <span className="ca-bezel" /><span className="ca-orbit" /><span className="ca-ring ca-r1" /><span className="ca-ring ca-r2" />
      <span className="ca-ring ca-r3" /><span className="ca-emit" /><span className="ca-core" /><span className="ca-pause"><i /><i /></span>
    </span>
  );
}

/** What someone is saying, or doing, over their head. */
function Bubble({ line }: { line: Line }) {
  return <p className={styles.bubble} data-bubble={line.does ? "does" : "says"}>{line.does ?? line.says}</p>;
}

/** becs: the site's lamp, listening, with her label under her wherever she stands. */
function Becs({ at, line }: { at: number; line: Line | null }) {
  return (
    <div className={styles.becs} data-person="becs" style={{ left: `calc(${pct(at)} - 6vh * var(--people, 1))` }}>
      {line && <Bubble line={line} />}
      <div className={styles.float}><Lamp /></div>
      <span className={styles.label} data-name>{tag({ name: "Becs", job: "Host" })}</span>
    </div>
  );
}

/** Someone at their spot on the floor: at their work, or on the screen they call in on. */
function AtWork({ person, onCall }: { person: Crew; onCall?: boolean }) {
  return onCall ? <div className={styles.call}><Portrait look={person.look} /></div> : <CrewFigure person={person} />;
}

/** One visit's floor: the crew behind the front rail, any walkers crossing, the desk computer, becs in front of it all, and the line being said, in
 * front too: whoever says it is drawn there again, unseen, to hold their words over their head. A line about someone only passing through is a caption. Nothing before the visit is picked. */
export function CrewFloor({ showId, visit, walkers, line = null }: { showId: string; visit: Visit | null; walkers: Walker[]; line?: Line | null }) {
  const accent = STUDIOS[showId]!.accent, speaker = visit?.crew.find(({ person }) => person.id === line?.who);
  return (
    <>
      <div className={styles.crew}>
        {visit?.rig && <div className={styles.rig} data-figure="rig" style={{ left: pct(RIG_SPOT) }}><Rig /></div>}
        {visit?.crew.map(({ person, at, onCall }, i) => {
          return (
            <div key={person.id} className={`${styles.who} ${person.figure === "director" ? styles.star : ""}`} data-figure={person.figure} data-person={person.id} data-on-call={onCall || undefined}
              style={{ left: pct(at), "--d": `-${(i * 3.7) % 14}s`, "--acc": accent } as CSSProperties}>
              <AtWork person={person} onCall={onCall} />
              <span className={styles.tag} data-name>{tag(person)}</span>
            </div>
          );
        })}
        {walkers.map((w) => (
          <div key={w.id} className={`${styles.who} ${styles.walker}`} data-figure="walker" style={{ left: pct(w.from), "--acc": accent, "--dist": `${(w.ltr ? 1 : -1) * WALK.travel}vh` } as CSSProperties}>
            <WalkerFigure c={w.person.look} ltr={w.ltr} />
            <span className={styles.tag} data-name>{tag(w.person)}</span>
          </div>
        ))}
      </div>
      <div className={styles.front} data-layer="front">
        {visit && <Becs at={visit.becsAt} line={line?.who === "becs" ? line : null} />}
        {speaker && (
          <div className={`${styles.who} ${styles.saying}`} data-figure={speaker.person.figure} data-person={speaker.person.id} data-on-call={speaker.onCall || undefined} style={{ left: pct(speaker.at) }}>
            <Bubble line={line!} />
            <AtWork {...speaker} />
          </div>
        )}
      </div>
      {line && !speaker && line.who !== "becs" && <div className={styles.caption} data-caption><Bubble line={line} /></div>}
    </>
  );
}

/** The longest the camera takes to reach someone. */
const GLIDE_MS = 1800;

/**
 * Puts the day's shift on the studio floor after the page loads, and now and then sends whoever has the cable across it. It
 * follows the page's stage (lib/stage.ts). While the episode plays, the camera holds on the desk and nobody wanders through. For
 * a skit, its cast come in and the camera goes to the people talking and holds, or, where the window is too narrow for them
 * all, to each as they speak. Nothing while motion is off.
 */
export function StudioCrew({ showId, strip }: { showId: string; strip: Strip | null }) {
  const [visit, setVisit] = useState<Visit | null>(null);
  const [walkers, setWalkers] = useState<Walker[]>([]);
  const [line, setLine] = useState<Line | null>(null);
  const floor = useRef<HTMLDivElement>(null), crossing = useRef<(id: string) => boolean>(() => false);
  const now = useStage(), here = now.on === "skit" && now.strips[now.at]!.showId === showId, staged = here ? now.strips[now.at]! : strip;

  // Who is on the floor: the day's people, or the cast of the strip being played. Nobody wanders through while an episode is on.
  useEffect(() => {
    if (!window.matchMedia(MOVING).matches) return;
    const day = staged?.date ?? easternToday(), today = pickVisit(showId, day, Math.random, staged);
    setVisit(today);
    const timers = new Set<number>();
    const later = (run: () => void, ms: number) => { const t = window.setTimeout(() => { timers.delete(t); run(); }, ms); timers.add(t); };
    let next = 0;
    const out = new Set<string>();
    const cross = (person: Crew | null) => {
      if (!person || out.has(person.id)) return;
      const layer = floor.current?.querySelector(`.${styles.crew}`);
      if (!layer) throw new Error("The studio's crew layer is missing");
      // Start just out of shot and cross the part of the floor the camera shows now.
      const r = layer.getBoundingClientRect();
      if (r.width === 0) return; // this studio is waiting its turn behind another (WeekStage)
      const inView = (-r.left / r.width) * FLOOR, wide = (window.innerWidth / r.width) * FLOOR;
      const ltr = Math.random() < 0.5, id = ++next;
      out.add(person.id);
      setWalkers((all) => [...all, { id, ltr, from: ltr ? inView - 34 * UNITS_PER_VH : inView + wide + 2 * UNITS_PER_VH, person }]);
      later(() => { out.delete(person.id); setWalkers((all) => all.filter((w) => w.id !== id)); }, (WALK.seconds / (STUDIOS[showId]!.people ?? 1) + 1) * 1000);
    };
    crossing.current = (id) => { const person = today.walkers.find((p) => p.id === id); cross(person ?? null); return person !== undefined; };
    if (today.walkers.length) {
      const send = () => later(() => { if (stage.get().on !== "episode") cross(nextAcross(today.walkers, out, next)); send(); }, 8000 + Math.random() * 30000);
      send();
    }
    return () => { timers.forEach(clearTimeout); setWalkers([]); };
  }, [showId, staged]);

  // What the camera does: holds on the desk while an episode is on, goes to whoever is talking in a skit, and pans otherwise.
  useEffect(() => {
    if (!(here || now.on === "episode") || !window.matchMedia(MOVING).matches) return;
    const pan = floor.current!.parentElement!;
    const layers = () => pan.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation && /pan\d/.test(a.animationName));
    // framed: the camera has gone to the whole group and is holding there.
    let turnTimer = 0, frame = 0, framed = false;
    const then = (run: () => void, ms: number) => { turnTimer = window.setTimeout(run, ms); };
    /** Where someone stands, in the floor's units, and how far across the window they are. */
    const place = (who: string) => {
      const r = floor.current!.querySelector(`[data-person="${who}"]`)?.getBoundingClientRect();
      if (!r) return null;
      const layer = floor.current!.querySelector(`.${styles.crew}`)!.getBoundingClientRect(), x = r.left + r.width / 2;
      return { x, at: ((x - layer.left) / layer.width) * FLOOR };
    };
    const glide = (at: number, run: () => void) => {
      const moving = layers(), from = Number(moving[0]!.currentTime), to = cameraTime(at, window.innerWidth, window.innerHeight, from);
      const start = performance.now(), ms = Math.min(GLIDE_MS, 400 + Math.abs(to - from) / 10);
      moving.forEach((a) => a.pause());
      const step = () => {
        const k = Math.min(1, (performance.now() - start) / ms), eased = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
        moving.forEach((a) => { a.currentTime = from + (to - from) * eased; });
        if (k < 1) frame = requestAnimationFrame(step);
        else run();
      };
      step();
    };
    const leave = () => { clearTimeout(turnTimer); cancelAnimationFrame(frame); setLine(null); layers().forEach((a) => a.play()); };
    if (now.on === "episode") { glide(MIDDLE, () => {}); return leave; }

    if (now.on !== "skit") return;
    const { lines } = now.strips[now.at]!, before = now.strips[now.at - 1];
    const play = (turn: number) => {
      const said = lines[turn];
      if (!said) { stage.set(nextStrip(now)); return; }
      if (crossing.current(said.who)) { setLine(said); then(() => play(turn + 1), sayMs(said)); return; }
      const say = () => { setLine(said); then(() => play(turn + 1), sayMs(said)); };
      const cast = lines.flatMap((l) => place(l.who) ?? []), all = cast.map((c) => c.x), margin = window.innerHeight * 0.17;
      const together = Math.max(...all) - Math.min(...all) < window.innerWidth - 2 * margin, here = place(said.who)!;
      if (together ? framed : here.x > margin && here.x < window.innerWidth - margin) { say(); return; }
      const spots = cast.map((c) => c.at);
      setLine(null);
      framed = together;
      glide(together ? (Math.min(...spots) + Math.max(...spots)) / 2 : here.at, say);
    };
    // The first line waits until the page has scrolled to the studio; once a reader leaves it wholly, the skit stops.
    const showing = whileSeen(() => then(() => play(0), 600 + (before && before.showId !== showId ? TRANSITION_MS : 0)), () => stage.set(NOTHING));
    const clear = document.querySelector("[data-stretch]")!;
    const watch = new IntersectionObserver(([entry]) => showing(entry!.isIntersecting));
    watch.observe(clear);
    return () => { watch.disconnect(); leave(); };
  }, [now, here, showId]);
  return <div ref={floor} style={{ display: "contents" }}><CrewFloor showId={showId} visit={visit} walkers={walkers} line={line} /></div>;
}
