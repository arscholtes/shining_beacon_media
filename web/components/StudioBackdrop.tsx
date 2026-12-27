import { cameraAt, LAYERS, layerHref, shotCameras, STUDIOS } from "../lib/studios.ts";
import styles from "./StudioBackdrop.module.css";
import { StudioCrew } from "./StudioCrew.tsx";
import { StudioPan } from "./StudioPan.tsx";

const PAN = [styles.f0, styles.f1, styles.f2, styles.f3, styles.f4];

/** A show's studio behind its whole page, from its Studio board: five layers panning on a loop with a crew and becs on the floor, or eight still shots down the page when motion is off. */
export function StudioBackdrop({ showId }: { showId: string }) {
  if (!STUDIOS[showId]) throw new Error(`No studio for "${showId}": add it to STUDIOS in lib/studios.ts and its drawings to public/studios`);
  return (
    <div className={styles.studio} aria-hidden="true">
      <div className={styles.pan}>
        {LAYERS.map((l, i) => <img key={i} src={layerHref(showId, i)} alt="" width={l.width} height={900} fetchPriority="low" decoding="async" className={PAN[i]} />)}
        <StudioCrew showId={showId} />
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
