// How a committee's page words what the record holds. Roles are always the source's own words.
import type { CommitteeMember } from "./db/committee.ts";

/** @return [CommitteeMember[]] the members the source gives a role other than member, in the roster's order */
export function officers(members: CommitteeMember[]): CommitteeMember[] {
  return members.filter((m) => m.role !== null && m.role.toLowerCase() !== "member");
}
