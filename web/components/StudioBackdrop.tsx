import type { CSSProperties } from "react";
import type { Strip } from "../lib/backstage.ts";
import { cameraAt, LAYERS, layerHref, shotCameras, STUDIOS } from "../lib/studios.ts";
import styles from "./StudioBackdrop.module.css";
import { StudioCrew } from "./StudioCrew.tsx";
import { StudioPan } from "./StudioPan.tsx";

const PAN = [styles.f0, styles.f1, styles.f2, styles.f3, styles.f4];

/** @return [Studio] the show's studio, or an error naming what to add when it has none */
function studioOf(showId: string) {
  const studio = STUDIOS[showId];
  if (!studio) throw new Error(`No studio for "${showId}": add it to STUDIOS in lib/studios.ts and its drawings to public/studios`);
  return studio;
}

/** A studio's five layers, each panning on the loop. */
function Layers({ showId }: { showId: string }) {
  return LAYERS.map((l, i) => <img key={i} src={layerHref(showId, i)} alt="" width={l.width} height={900} fetchPriority="low" decoding="async" className={PAN[i]} />);
}

/**
 * A show's studio behind its whole page, from its Studio board: five layers panning on a loop with a crew and becs on the
 * floor, playing the day's Backstage strip when it is set there, or eight still shots down the page when motion is off. Given the whole lineup instead, it holds every show's
 * studio behind the /shows panels and shows one at a time, switching as the reader crosses into the next show; with motion
 * off it draws nothing, since each panel carries its own still studio. Given a week of strips and which one is playing, it
 * holds that week's studios with their casts and goes to each strip's in turn.
 */
export function StudioBackdrop(props: { showId: string; strip?: Strip | null } | { lineup: string[] } | { week: Strip[]; at: number }) {
  if ("week" in props) return <WeekStage {...props} />;
  if ("lineup" in props) return <LineupStage lineup={props.lineup} />;
  const { showId, strip = null } = props;
  const { people } = studioOf(showId);
  return (
    <div className={styles.studio} aria-hidden="true" style={people ? { "--people": people } as CSSProperties : undefined}>
      <div className={styles.pan}>
        <Layers showId={showId} />
        <StudioCrew showId={showId} strip={strip} />
      </div>
      <div className={styles.strip}>
        {shotCameras().map((camera) => (
          <svg key={camera} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
            {cameraAt(camera).map((x, i) => <image key={i} href={layerHref(showId, i)} x={x} y={0} width={LAYERS[i]!.width} height={900} />)}
          </svg>
        ))}
      </div>
      <div className={styles.veil} />
      <StudioPan />
    </div>
  );
}

/** A week's studios, stacked, each with the cast of its latest strip so far; StudioPan goes to the one now playing. */
function WeekStage({ week, at }: { week: Strip[]; at: number }) {
  const rooms = [...new Set(week.map((s) => s.showId))];
  return (
    <div className={`${styles.studio} ${styles.lineup}`} aria-hidden="true" data-lineup-stage data-shown>
      <div className={styles.rooms}>
        {rooms.map((showId, i) => {
          const { accent, people } = studioOf(showId), cast = week.slice(0, at + 1).findLast((s) => s.showId === showId) ?? week.find((s) => s.showId === showId)!;
          return (
            <div key={showId} className={styles.room} data-lineup-studio={i} data-role={i === 0 ? "on" : undefined} style={{ "--acc": accent, ...(people && { "--people": people }) } as CSSProperties}>
              <div className={styles.pan}><Layers showId={showId} /><StudioCrew showId={showId} strip={cast} /></div>
              <div className={styles.scan} />
            </div>
          );
        })}
      </div>
      <div className={styles.veil} />
      <StudioPan to={rooms.indexOf(week[at]!.showId)} />
    </div>
  );
}

/** Every show's studio, stacked; StudioPan marks which one is on (`data-role`) and plays the hologram between them. */
function LineupStage({ lineup }: { lineup: string[] }) {
  const total = String(lineup.length).padStart(2, "0");
  return (
    <div className={`${styles.studio} ${styles.lineup}`} aria-hidden="true" data-lineup-stage>
      <div className={styles.rooms}>
        {lineup.map((showId, i) => {
          const studio = studioOf(showId);
          return (
            <div key={showId} className={styles.room} data-lineup-studio={i} data-role={i === 0 ? "on" : undefined} style={{ "--acc": studio.accent } as CSSProperties}>
              <div className={styles.pan}><Layers showId={showId} /></div>
              <div className={styles.scan} />
              <p className={styles.count}>{`${String(i + 1).padStart(2, "0")} / ${total} · ${studio.room}`}</p>
            </div>
          );
        })}
      </div>
      <div className={styles.veil} />
      <StudioPan lineup />
    </div>
  );
}
