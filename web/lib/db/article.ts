// What an article's page and cards read: published articles only. A draft has no published date and is never returned.
import type { Draft, FactSheet, Writer } from "../writers.ts";
import { sql } from "./client.ts";

type Sql = typeof sql;

export type ArticleEntry = {
  id: string; writer: Writer; headline: string; summary: string;
  /** the editor whose text differs from the writer's draft; null when nobody changed it */
  editor: string | null;
  published: string;
};
export type Article = ArticleEntry & {
  /** the article, paragraphs separated by a blank line */
  body: string;
  sources: Draft["sources"];
  /** the record's fact sheet for its roll call as it stood when the article was published */
  sheet: FactSheet;
};
/** What an article can be about, as editorial.media_link names it. */
export type About = "bill" | "vote_event" | "person";

const entry = (q: Sql) => q`m.id, a.writer, m.title as headline, m.dek as summary, a.edited_by as editor, m.published`;

/**
 * @param id [string] an article's id
 * @return [Promise<Article | null>] the published article with its source list and fact sheet; null for a draft or an unknown id
 */
export async function articlePage(id: string, q: Sql = sql): Promise<Article | null> {
  const [article] = await q<Article[]>`
    select ${entry(q)}, a.body, a.draft->'sources' as sources, a.sheet
    from editorial.article a join editorial.media_item m on m.id = a.media_id
    where m.id = ${id} and m.published is not null`;
  return article ?? null;
}

/**
 * @param kind [About] what the articles are about
 * @param id [string] its id in the record
 * @return [Promise<ArticleEntry[]>] the published articles about it, newest first
 */
export async function articlesAbout(kind: About, id: string, q: Sql = sql): Promise<ArticleEntry[]> {
  return q<ArticleEntry[]>`
    select ${entry(q)}
    from editorial.media_link l
    join editorial.article a on a.media_id = l.media_id
    join editorial.media_item m on m.id = a.media_id
    where l.entity_type = ${kind} and l.entity_id = ${id} and m.published is not null
    order by m.published desc, m.id`;
}

/**
 * @param most [number] how many to return
 * @return [Promise<ArticleEntry[]>] the newest published articles, newest first
 */
export async function latestArticles(most: number, q: Sql = sql): Promise<ArticleEntry[]> {
  return q<ArticleEntry[]>`
    select ${entry(q)}
    from editorial.article a join editorial.media_item m on m.id = a.media_id
    where m.published is not null
    order by m.published desc, m.id limit ${most}`;
}
