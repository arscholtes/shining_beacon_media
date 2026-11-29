// What a roll call's page reads: the vote as its source gives it, every member's answer with their party on the day, and
// any name the source lists that matches no person we hold. With-party comes from public_record.party_line_vote.
import { sql } from "./client.ts";

type Sql = typeof sql;

export type VotePage = {
  id: string; chamber: string | null; congress: number | null; session: number | null; rollNumber: number | null;
  date: string | null; time: string | null; question: string | null; motion: string | null; voteType: string | null;
  threshold: string | null;
  /** the source's own word for the outcome; empty where the source gives none */
  result: string | null;
  yea: number | null; nay: number | null; present: number | null; notVoting: number | null;
  /** the source's own totals, kept only when they differ from its member rows */
  statedTotals: Record<string, number> | null;
  /** the source's own words about the vote, such as that its data is unavailable */
  sourceNote: string | null;
  bill: { id: string; identifier: string; title: string | null } | null;
  url: string | null; sourceId: string | null;
};

export type VoteMember = {
  personId: string; name: string; party: string | null; place: string | null; option: string;
  /** whether they took the side most of their party took; null where the view counts no side */
  withParty: boolean | null;
};

export type ListedVoter = { scheme: string; value: string; name: string | null; party: string | null; state: string | null; option: string | null };

/** @return [Promise<VotePage | null>] the roll call and the bill it was on, or null for an id no roll call has */
export async function votePage(id: string, q: Sql = sql): Promise<VotePage | null> {
  const [row] = await q<VotePage[]>`
    select v.id, bd.name as chamber, v.congress, v.session, v.roll_number as "rollNumber", v.date, v.time, v.question, v.motion,
           v.vote_type as "voteType", v.threshold, v.result, v.yea, v.nay, v.present, v.not_voting as "notVoting",
           v.stated_totals as "statedTotals", v.source_note as "sourceNote",
           case when b.id is null then null
                else json_build_object('id', b.id, 'identifier', b.identifier, 'title', coalesce(b.short_title, b.title)) end as bill,
           v.url, v.source_id as "sourceId"
    from public_record.vote_event v
    left join public_record.body bd on bd.id = v.body_id
    left join public_record.bill b on b.id = v.bill_id
    where v.id = ${id}`;
  return row ?? null;
}

/** @return [Promise<VoteMember[]>] every member's answer, by name, with their party and seat in the chamber on the vote's day */
export async function voteMembers(id: string, q: Sql = sql): Promise<VoteMember[]> {
  return q<VoteMember[]>`
    select vp.person_id as "personId", p.name, t.party, j.name as place, vp.option, plv.with_party as "withParty"
    from public_record.vote_position vp
    join public_record.vote_event ve on ve.id = vp.vote_event_id
    join public_record.person p on p.id = vp.person_id
    left join lateral (
      select t.party, t.jurisdiction_id from public_record.term t
      where t.person_id = vp.person_id and t.body_id = ve.body_id and t.start_date <= ve.date and ve.date < t.end_date
      order by t.start_date desc limit 1
    ) t on true
    left join public_record.jurisdiction j on j.id = t.jurisdiction_id
    left join public_record.party_line_vote plv on plv.vote_event_id = ve.id and plv.person_id = vp.person_id
    where vp.vote_event_id = ${id}
    order by p.name, vp.person_id`;
}

/** @return [Promise<ListedVoter[]>] the names the roll call lists that match no person we hold, as the source prints them */
export async function listedVoters(id: string, q: Sql = sql): Promise<ListedVoter[]> {
  return q<ListedVoter[]>`
    select scheme, value, name, party, state, option from public_record.vote_listed_voter where vote_event_id = ${id} order by name, value`;
}
