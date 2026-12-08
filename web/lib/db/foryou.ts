// What a signed-in reader's front page reads from the collectors' tables, for the people and districts that are theirs.
import { sql } from "./client.ts";
import type { BillEntry, VoteEntry } from "./home.ts";

type Sql = typeof sql;

export type Place = { id: string; name: string; type: string };
export type Position = { personId: string; name: string; option: string };
export type MemberVote = VoteEntry & { positions: Position[] };

/** @return [Promise<Place[]>] the names of these districts, from the state down to the statehouse district */
export async function placesOf(divisions: string[], q: Sql = sql): Promise<Place[]> {
  return q<Place[]>`
    select id, name, type from public_record.jurisdiction where id = any(${divisions}::text[])
    order by array_position(array['state','federal_district','territory','congressional_district','state_upper_district','state_lower_district','county','place','school_district'], type), name`;
}

/**
 * @param people [string[]] person ids: a reader's members and anyone they follow
 * @return [Promise<MemberVote[]>] the `limit` newest roll calls any of them voted on, each with only their positions, as the source recorded them
 */
export async function memberVotes(people: string[], limit: number, q: Sql = sql): Promise<MemberVote[]> {
  // The newest roll calls are picked first so positions are gathered for those alone: gathered for every roll call
  // a long-serving delegation answered (54,581 positions for one Massachusetts district), it took 288-317 ms.
  return q<MemberVote[]>`
    with picked as materialized (
      select v.id from public_record.vote_event v
      where v.id in (select vp.vote_event_id from public_record.vote_position vp where vp.person_id = any(${people}::text[]))
      order by v.date desc nulls last, v.time desc nulls last, v.id desc
      limit ${limit}
    )
    select v.id, b.name as chamber, v.date, v.question, v.result, v.yea, v.nay, v.not_voting as "notVoting",
           case when bl.id is null then null
                else json_build_object('id', bl.id, 'identifier', bl.identifier, 'title', coalesce(bl.short_title, bl.title)) end as bill,
           v.url, v.source_id as "sourceId",
           (select json_agg(json_build_object('personId', p.id, 'name', p.name, 'option', vp.option) order by p.name)
            from public_record.vote_position vp join public_record.person p on p.id = vp.person_id
            where vp.vote_event_id = v.id and vp.person_id = any(${people}::text[])) as positions
    from picked k
    join public_record.vote_event v on v.id = k.id
    join public_record.body b on b.id = v.body_id
    left join public_record.bill bl on bl.id = v.bill_id
    order by v.date desc nulls last, v.time desc nulls last, v.id desc`;
}

/** @return [Promise<BillEntry[]>] the `limit` newest bills these people introduced */
export async function billsBy(people: string[], limit: number, q: Sql = sql): Promise<BillEntry[]> {
  // The newest bills are picked first so bill_status is worked out for those bills only.
  return q<BillEntry[]>`
    with picked as (
      select id from public_record.bill where sponsor_id = any(${people}::text[])
      order by introduced desc nulls last, id desc
      limit ${limit}
    )
    select bl.id, 'bill_introduced' as event, bl.introduced as date, bl.identifier, coalesce(bl.short_title, bl.title) as title,
           p.name as sponsor, s.step, s.step_name as "stepName", bl.source_id as "sourceId"
    from picked k
    join public_record.bill bl on bl.id = k.id
    join public_record.bill_status s on s.bill_id = bl.id and s.bill_id = any(array(select id from picked))
    left join public_record.person p on p.id = bl.sponsor_id
    order by bl.introduced desc nulls last, bl.id desc`;
}
