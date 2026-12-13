// What search reads: members by name, bills by number or title, and committees by name.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type SearchResults = {
  members: { id: string; name: string; office: string | null }[];
  bills: { id: string; identifier: string; title: string | null; congress: string }[];
  committees: { id: string; name: string }[];
};

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** How much of what a reader types is searched: matching every bill title costs more the longer the text. */
const MAX_SEARCH_CHARACTERS = 100;

/** @return [string] the first 100 characters of what a reader typed, without the spaces around them */
export function searchText(typed: string): string {
  return [...typed.trim()].slice(0, MAX_SEARCH_CHARACTERS).join("").trim();
}

/** @return [Promise<SearchResults>] up to `limit` of each kind matching the words; a bill whose number matches comes first */
export async function search(words: string, limit: number, q: Sql = sql): Promise<SearchResults> {
  const text = searchText(words);
  const like = `%${escapeLike(text)}%`;
  const number = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const [members, bills, committees] = await Promise.all([
    q<SearchResults["members"]>`
      select p.id, p.name,
             (select t.office from public_record.term t where t.person_id = p.id order by t.start_date desc nulls last limit 1) as office
      from public_record.person p where p.name ilike ${like}
      order by lower(p.name) = lower(${text}) desc, p.name, p.id limit ${limit}`,
    q<SearchResults["bills"]>`
      select b.id, b.identifier, coalesce(b.title, b.short_title) as title, b.session as congress
      from public_record.bill b
      where regexp_replace(lower(b.identifier), '[^a-z0-9]', '', 'g') = ${number} or b.title ilike ${like} or b.short_title ilike ${like}
      order by regexp_replace(lower(b.identifier), '[^a-z0-9]', '', 'g') = ${number} desc, b.session::int desc, b.id limit ${limit}`,
    q<SearchResults["committees"]>`
      select id, name from public_record.committee where name ilike ${like} order by name, id limit ${limit}`,
  ]);
  return { members, bills, committees };
}
