import type { Episode } from "../lib/db/onair.ts";
import styles from "./VideoCard.module.css";

export const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
export const EDITIONS = { house: "House edition", senate: "Senate edition" } as const;

/** YouTube's copies of a video's thumbnail: 480 wide for every screen, 1280 wide for sharp ones. */
export const thumbnail = (id: string) => ({
  src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  srcSet: `https://i.ytimg.com/vi/${id}/hqdefault.jpg 480w, https://i.ytimg.com/vi/${id}/maxresdefault.jpg 1280w`,
});

/**
 * One published episode, from the VideoCard board: its thumbnail, with its edition, title, Like and Comment laid over it,
 * then its date, documents shown and where to watch. Without a YouTube video the panel is the show's colours, with no
 * Like or Comment. Liking and commenting happen on YouTube; the site keeps nothing about who pressed them.
 * @param what what the video is, as its buttons say it
 */
export function VideoCard({ episode, what = "episode" }: { episode: Episode; what?: "episode" | "skit" }) {
  const video = episode.youtubeId ? `https://www.youtube.com/watch?v=${episode.youtubeId}` : null;
  const watch = video ? { href: video, label: "Watch on YouTube" } : episode.url ? { href: episode.url, label: "Watch" } : null;
  return (
    <article className={styles.card}>
      <div className={styles.thumb}>
        {episode.youtubeId && (
          <img className={styles.picture} {...thumbnail(episode.youtubeId)} sizes="(max-width: 640px) 100vw, 420px"
            alt="" referrerPolicy="no-referrer" loading="lazy" />
        )}
        <span className={styles.shade} aria-hidden="true" />
        {episode.edition && <span className={styles.chip}>{EDITIONS[episode.edition]}</span>}
        <h3 className={styles.title}>{watch ? <a href={watch.href} rel="noreferrer">{episode.title}</a> : episode.title}</h3>
        {video && (
          <span className={styles.actions}>
            <a href={video} className={styles.action} rel="noreferrer" aria-label={`Like this ${what} on YouTube`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21h4V9H2v12zm20-11a2 2 0 0 0-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6c-.4.4-.6.9-.6 1.4v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-2z" /></svg>
              <span>Like</span>
            </a>
            <a href={video} className={styles.action} rel="noreferrer" aria-label={`Comment on this ${what} on YouTube`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2z" /></svg>
              <span>Comment</span>
            </a>
          </span>
        )}
      </div>
      <span className={styles.meta}>
        {episode.published && <span>{DATE.format(new Date(episode.published))}</span>}
        {episode.sources > 0 && <span>{`Sources: ${episode.sources} ${episode.sources === 1 ? "document" : "documents"}`}</span>}
        {watch && <a href={watch.href} rel="noreferrer">{watch.label}</a>}
      </span>
    </article>
  );
}
