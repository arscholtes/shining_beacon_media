import type { Episode } from "../lib/db/onair.ts";
import styles from "./VideoCard.module.css";

const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const EDITIONS = { house: "House edition", senate: "Senate edition" } as const;

/** One published episode, from the VideoCard board: its edition and date, title, line, documents shown, and where to watch it. */
export function VideoCard({ episode, lead = false }: { episode: Episode; lead?: boolean }) {
  const watch = episode.youtubeId ? { href: `https://www.youtube.com/watch?v=${episode.youtubeId}`, label: "Watch on YouTube" }
    : episode.url ? { href: episode.url, label: "Watch" } : null;
  const Title = lead ? "h3" : "h4";
  return (
    <article className={`${styles.card} ${lead ? styles.lead : ""}`}>
      <span className="eyebrow">{[episode.edition && EDITIONS[episode.edition], episode.published && DATE.format(new Date(episode.published))].filter(Boolean).join(" · ")}</span>
      <Title className={styles.title}>{episode.title}</Title>
      {episode.dek && <p className={styles.dek}>{episode.dek}</p>}
      <span className={styles.meta}>
        {episode.sources > 0 && <span>{`Sources: ${episode.sources} ${episode.sources === 1 ? "document" : "documents"}`}</span>}
        {watch && <a href={watch.href} rel="noreferrer">{watch.label}</a>}
      </span>
    </article>
  );
}
