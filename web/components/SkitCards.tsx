import type { Strip } from "../lib/backstage.ts";
import { DAY } from "./BackstageStrip.tsx";
import styles from "./SkitCards.module.css";
import { VideoCard } from "./VideoCard.tsx";

/**
 * The skits that are on video, each in an episode's card, newest first. Draws nothing until one is.
 * @param strips [Strip[]] newest first; those with no video yet are left out
 * @param most [number] how many to show, with a link to the rest on Backstage; every one when it is not given
 */
export function SkitCards({ strips, most = Infinity }: { strips: Strip[]; most?: number }) {
  const filmed = strips.filter((s) => s.youtubeId);
  if (filmed.length === 0) return null;
  return (
    <section id="skits" aria-labelledby="skits-h">
      <div className="section-head"><h2 id="skits-h">Skits</h2>{filmed.length > most && <a href="/backstage#skits" className="more">Every skit</a>}</div>
      <div className={styles.cards}>
        {filmed.slice(0, most).map((s) => (
          <VideoCard key={s.date} what="skit" episode={{ id: `skit-${s.date}`, title: `Backstage · ${DAY.format(new Date(s.date))}`, dek: null, segment: null, published: s.date, url: null, youtubeId: s.youtubeId!, edition: null, sources: 0 }} />
        ))}
      </div>
    </section>
  );
}
