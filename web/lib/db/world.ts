// What the World desk reads from the record. Senate roll calls carry no vote type, so each list is picked by the
// Senate's own question and motion wording, and the arms resolutions by their own titles. A bill's session is its Congress,
// as the bill loader writes it, and its index keeps the arms list from reading every bill.
import { sql } from "./client.ts";

type Sql = typeof sql;

/** A Senate roll call as the desk lists it, in the Senate's words. */
export type SenateVote = {
  id: string; date: string | null;
  /** the Senate's description of what was voted on */
  motion: string | null;
  /** the source's own word for the outcome */
  result: string | null;
  /** the vote the Senate says was required, "2/3" or "1/2" */
  threshold: string | null;
  yea: number | null; nay: number | null; sourceId: string | null;
};

export type ArmsVote = { id: string; chamber: string; date: string | null; question: string | null; result: string | null; yea: number | null; nay: number | null };
export type ArmsResolution = { id: string; identifier: string; title: string | null; introduced: string | null; sourceId: string | null; votes: ArmsVote[] };

/** @return [Promise<SenateVote[]>] the `limit` newest Senate votes on a resolution of ratification */
export async function treatyVotes(limit: number, q: Sql = sql): Promise<SenateVote[]> {
  return q<SenateVote[]>`
    select id, date, motion, result, threshold, yea, nay, source_id as "sourceId"
    from public_record.vote_event
    where body_id = 'us-senate' and question = 'On the Resolution of Ratification'
    order by date desc nulls last, roll_number desc nulls last, id desc
    limit ${limit}`;
}

/** @return [Promise<number | null>] the newest Congress the record holds a roll call in; null when it holds none */
export async function latestCongress(q: Sql = sql): Promise<number | null> {
  const [row] = await q<{ congress: number | null }[]>`select max(congress) as congress from public_record.vote_event`;
  return row!.congress;
}

/**
 * @param congress [number] the Congress to list
 * @return [Promise<SenateVote[]>] the Senate's votes on a single nomination to an ambassador's or a representative's post, the newest first
 */
export async function ambassadorVotes(congress: number, q: Sql = sql): Promise<SenateVote[]> {
  return q<SenateVote[]>`
    select id, date, motion, result, threshold, yea, nay, source_id as "sourceId"
    from public_record.vote_event
    where body_id = 'us-senate' and congress = ${congress} and question = 'On the Nomination'
      and (motion ilike '%to be Ambassador%' or motion ~* 'to be (the )?(Deputy )?(United States |U[.]S[.] )?(Permanent )?Representative (of the United States|of the U[.]S[.]A[.]|to |on )')
    order by date desc nulls last, roll_number desc nulls last, id desc`;
}

/**
 * @param congress [number] the Congress to list
 * @return [Promise<ArmsResolution[]>] the joint resolutions of disapproval of a sale or export of defense articles, the newest filed first, each with its roll calls newest first
 */
export async function armsResolutions(congress: number, q: Sql = sql): Promise<ArmsResolution[]> {
  return q<ArmsResolution[]>`
    select b.id, b.identifier, b.title, b.introduced, b.source_id as "sourceId",
           coalesce((select json_agg(json_build_object('id', v.id, 'chamber', bo.name, 'date', v.date, 'question', v.question,
                                                       'result', v.result, 'yea', v.yea, 'nay', v.nay)
                                     order by v.date desc, v.roll_number desc nulls last, v.id desc)
                     from public_record.vote_event v join public_record.body bo on bo.id = v.body_id
                     where v.bill_id = b.id), '[]'::json) as votes
    from public_record.bill b
    where b.session = ${String(congress)} and (b.id like ${`us-${congress}-hjres-%`} or b.id like ${`us-${congress}-sjres-%`})
      and b.title ilike '%congressional disapproval%' and b.title ilike '%defense articles%'
    order by b.introduced desc nulls last, b.id desc`;
}
