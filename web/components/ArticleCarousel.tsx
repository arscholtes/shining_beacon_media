"use client";
// The front page's row of published articles under the top story. It scrolls sideways and snaps to each card; past three
// cards, a newer and an older button page through it. Smooth scrolling is the stylesheet's, so it stops under
// prefers-reduced-motion, and nothing moves unless the reader moves it.
import { useRef } from "react";
import type { ArticleEntry } from "../lib/db/article.ts";
import styles from "./ArticleCarousel.module.css";
import { ArticleCard } from "./EntryCard.tsx";

const FITS = 3;

/**
 * @param articles [ArticleEntry[]] the published articles after the one leading the page, newest first
 * @return [JSX.Element | null] the articles as a sideways row of cards, with paging buttons past three; nothing for none
 */
export function ArticleCarousel({ articles }: { articles: ArticleEntry[] }) {
  const track = useRef<HTMLDivElement>(null);
  if (articles.length === 0) return null;
  const page = (direction: -1 | 1) => {
    const row = track.current!;
    row.scrollBy({ left: direction * row.clientWidth });
  };
  return (
    <section className={styles.carousel} aria-label="More of our reporting">
      <div ref={track} className={styles.track} tabIndex={0}>
        {articles.map((a) => <ArticleCard key={a.id} article={a} />)}
      </div>
      {articles.length > FITS && (
        <div className={styles.arrows}>
          <button type="button" aria-label="Newer articles" onClick={() => page(-1)}>←</button>
          <button type="button" aria-label="Older articles" onClick={() => page(1)}>→</button>
        </div>
      )}
    </section>
  );
}
