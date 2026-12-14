import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleView, WithdrawnArticleView } from "../../../components/ArticleView.tsx";
import { articlePage, withdrawnArticle } from "../../../lib/db/article.ts";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const article = await articlePage(id);
  if (article) return { title: `${article.headline} · Shining Beacon Media`, description: article.summary };
  return (await withdrawnArticle(id)) ? { title: "Withdrawn article · Shining Beacon Media" } : {};
}

/** A published article's page, or a withdrawn one's notice in its place. A draft has none. There is no artboard for it yet. */
export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const article = await articlePage(id);
  if (article) return <ArticleView article={article} />;
  const withdrawn = await withdrawnArticle(id);
  if (!withdrawn) notFound();
  return <WithdrawnArticleView withdrawn={withdrawn} />;
}
