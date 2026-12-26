import type { CSSProperties, ReactNode } from "react";
import type { Show } from "../lib/db/record.ts";
import { DIRECTORY_DRAWING, FLOORS, markHref, STUDIOS } from "../lib/studios.ts";
import styles from "./StudioDirectory.module.css";
import { ShowStatus } from "./ShowStatus.tsx";

/** Each show's name as its directory card sets it, in the show's own face. */
const WORDMARKS: Record<string, ReactNode> = {
  "yea-or-nay": (
    <span className={styles.line} style={{ fontFamily: "var(--font-display), Georgia, serif", letterSpacing: "-0.01em" }}>
      <span style={{ color: "#4F7BFF" }}>Yea</span>{" "}
      <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontStyle: "italic", fontSize: ".7em", color: "#C3CCE2" }}>or</span>{" "}
      <span style={{ color: "#F28C38" }}>Nay</span>
    </span>
  ),
  "the-whip-count": (
    <span className={styles.stack} style={{ fontFamily: "var(--font-barlow), 'Arial Narrow', sans-serif", textTransform: "uppercase", lineHeight: 0.86, gap: ".08em" }}>
      <span style={{ fontSize: ".36em", fontWeight: 600, letterSpacing: ".34em", color: "#56E0C2" }}>The</span>
      <span style={{ fontSize: "1.12em", fontWeight: 700, letterSpacing: ".01em" }}>Whip Count</span>
    </span>
  ),
  "faithfully-executed": (
    <span className={styles.stack} style={{ lineHeight: 0.9 }}>
      <span style={{ fontFamily: "var(--font-pinyon), cursive", fontSize: "1.34em", color: "#E6EAF4", paddingRight: ".1em" }}>Faithfully</span>
      <span style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: ".4em", letterSpacing: ".46em", color: "#B8C2DC", marginTop: ".12em", paddingLeft: ".5em" }}>EXECUTED</span>
    </span>
  ),
  "so-ordered": (
    <span className={styles.line} style={{ fontFamily: "var(--font-cinzel), Georgia, serif", fontSize: ".92em", fontWeight: 600, letterSpacing: ".14em", color: "#E2B654" }}>SO ORDERED</span>
  ),
  "the-several-states": (
    <span className={styles.stack} style={{ fontFamily: "var(--font-besley), Georgia, serif", lineHeight: 0.95, gap: ".12em" }}>
      <span style={{ fontSize: ".36em", fontWeight: 500, letterSpacing: ".3em", textTransform: "uppercase", color: "#B49CFF" }}>The Several</span>
      <span style={{ fontSize: "1.1em", fontWeight: 800, letterSpacing: "-.01em" }}>States</span>
    </span>
  ),
  "among-nations": (
    <span className={styles.stack} style={{ fontFamily: "var(--font-marcellus), Georgia, serif", lineHeight: 0.95, gap: ".1em" }}>
      <span style={{ fontSize: ".36em", letterSpacing: ".46em", color: "#B7C96A", paddingLeft: ".1em" }}>AMONG</span>
      <span style={{ fontSize: "1.14em", letterSpacing: ".005em" }}>Nations</span>
    </span>
  ),
  "in-congress-assembled": (
    <span className={styles.stack} style={{ fontFamily: "var(--font-old-standard), Georgia, serif", lineHeight: 0.95 }}>
      <span style={{ fontSize: "1.06em", fontStyle: "italic", color: "#EADFC0" }}>In Congress</span>
      <span style={{ fontSize: ".4em", letterSpacing: ".44em", color: "#C9B57E", marginTop: ".2em", paddingLeft: ".12em" }}>ASSEMBLED</span>
    </span>
  ),
};

/** The StudioDirectory board: the lighthouse cut through, floor by floor, with a card leading to each show and the reader's own marked. A studio whose show is not in the lineup yet has no card. */
export function StudioDirectory({ current, lineup }: { current: string; lineup: Show[] }) {
  const missing = lineup.find((s) => !STUDIOS[s.id] || !WORDMARKS[s.id]);
  if (missing) throw new Error(`No studio for "${missing.id}": add it to STUDIOS in lib/studios.ts and its wordmark here`);
  const byId = new Map(lineup.map((s) => [s.id, s]));
  return (
    <nav aria-label="The seven studios" className={styles.directory}>
      <img src={DIRECTORY_DRAWING} alt="" width={1200} height={150} loading="lazy" decoding="async" className={styles.drawing} />
      <div className={styles.floors}>
        {FLOORS.map((floor) => (
          <div key={floor.name} className={styles.floor}>
            <span className={styles.floorName}>{floor.name}</span>
            <div className={`${styles.rooms} ${floor.shows.length === 1 ? styles.centred : ""}`}>
              {floor.shows.filter((id) => byId.has(id)).map((id) => <Card key={id} show={byId.get(id)!} here={id === current} wide={floor.name !== "Main floor"} />)}
            </div>
          </div>
        ))}
      </div>
      <div className={styles.foot}><span>The lighthouse, cut through from the west</span><span className={styles.motto}>E Pluribus Unum</span></div>
    </nav>
  );
}

/** One studio's card: its number and room, the show's mark and name, and whether the show is still in development. */
function Card({ show, here, wide }: { show: Show; here: boolean; wide: boolean }) {
  const s = STUDIOS[show.id]!;
  const look = { "--card": s.card, "--edge": here ? s.accent : s.line, "--glow": here ? `0 0 0 1px ${s.accent}, 0 0 34px ${s.glow}` : "none",
    "--bar": s.bar, "--bar-shown": here ? 1 : 0.45 } as CSSProperties;
  const status = here || show.published ? null : `studio-status-${show.id}`;
  return (
    <a href={`/shows/${show.id}`} aria-label={`Studio ${s.num}, ${s.room}: ${show.name}`} aria-current={here ? "page" : undefined}
      aria-describedby={status ?? undefined} className={`${styles.card} ${wide ? styles.wide : ""}`} style={look}>
      <span className={styles.top}><span>{`Studio ${s.num} · ${s.room}`}</span>{here && <span className={styles.here}>You are here</span>}</span>
      <span className={styles.mark} aria-hidden="true"><img src={markHref(show.id)} alt="" width={40} height={40} loading="lazy" decoding="async" />{WORDMARKS[show.id]}</span>
      {status && <span id={status}><ShowStatus show={show} /></span>}
      <span className={styles.bar} aria-hidden="true" />
    </a>
  );
}
