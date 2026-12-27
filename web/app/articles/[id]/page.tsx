import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleView } from "../../../components/ArticleView.tsx";
import { articlePage } from "../../../lib/db/article.ts";

// The same for every reader: rendered once every ten minutes and served from the server's memory in between.
export const dynamic = "force-static";
export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const article = await articlePage((await params).id);
  return article ? { title: `${article.headline} · Shining Beacon Media`, description: article.summary } : {};
}

/** A published article's page. A draft has none. There is no artboard for it yet. */
export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const article = await articlePage((await params).id);
  if (!article) notFound();
  return <ArticleView article={article} />;
}
