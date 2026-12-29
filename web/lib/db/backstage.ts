// The Backstage strips a reader may see: approved by a named editor, and never before their day.
import type { Strip } from "../backstage.ts";
import { weekDays } from "../calendar.ts";
import { sql } from "./client.ts";

type Sql = typeof sql;

/**
 * @param monday [string] the week, by its Monday, YYYY-MM-DD
 * @param today [string] today in Eastern time, YYYY-MM-DD
 * @return [Promise<Strip[]>] the week's approved strips up to today, newest first
 */
export async function stripsOfWeek(monday: string, today: string, q: Sql = sql): Promise<Strip[]> {
  return q<Strip[]>`
    select strip_date as date, show_id as "showId", clock, today, lines, facts, youtube_id as "youtubeId" from editorial.backstage_strip
    where strip_date between ${monday} and ${weekDays(monday)[6]!} and strip_date <= ${today} and approved_by is not null
    order by strip_date desc`;
}

/** @return [Promise<{ first: string; newest: string } | null>] the days of the story's first strip and its newest one shown so far; null before the first */
export async function stripSpan(today: string, q: Sql = sql): Promise<{ first: string; newest: string } | null> {
  const [span] = await q<{ first: string | null; newest: string | null }[]>`
    select min(strip_date) as first, max(strip_date) as newest from editorial.backstage_strip where strip_date <= ${today} and approved_by is not null`;
  return span!.first === null ? null : (span as { first: string; newest: string });
}

/** @return [Promise<Strip[]>] every approved strip set in one show's studio up to today, newest first */
export async function stripsIn(showId: string, today: string, q: Sql = sql): Promise<Strip[]> {
  return q<Strip[]>`
    select strip_date as date, show_id as "showId", clock, today, lines, facts, youtube_id as "youtubeId" from editorial.backstage_strip
    where show_id = ${showId} and strip_date <= ${today} and approved_by is not null
    order by strip_date desc`;
}

/** @return [Promise<string | null>] the newest approved words on what has happened in a show's studio, from their Monday on */
export async function soFar(showId: string, today: string, q: Sql = sql): Promise<string | null> {
  const [row] = await q<{ words: string }[]>`
    select words from editorial.backstage_so_far where show_id = ${showId} and week <= ${today} and approved_by is not null
    order by week desc limit 1`;
  return row?.words ?? null;
}

/** @return [Promise<Strip | null>] one day's approved strip, or null when there is none or its day is after `latest` */
export async function stripOn(date: string, latest: string, q: Sql = sql): Promise<Strip | null> {
  const [strip] = await q<Strip[]>`
    select strip_date as date, show_id as "showId", clock, today, lines, facts, youtube_id as "youtubeId" from editorial.backstage_strip
    where strip_date = ${date} and strip_date <= ${latest} and approved_by is not null`;
  return strip ?? null;
}

/** @return [Promise<Strip[]>] every approved strip with a video up to today, from every studio, newest first */
export async function filmedStrips(today: string, q: Sql = sql): Promise<Strip[]> {
  return q<Strip[]>`
    select strip_date as date, show_id as "showId", clock, today, lines, facts, youtube_id as "youtubeId" from editorial.backstage_strip
    where youtube_id is not null and strip_date <= ${today} and approved_by is not null
    order by strip_date desc`;
}
