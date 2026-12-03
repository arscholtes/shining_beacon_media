// How the Statehouse page reads a state from its address and lays out a chamber's seats in party colours.
import type { MapSeat } from "../components/SeatMap.tsx";
import { chamberShape, hemicycle, seatOrder, type StateSeated } from "./floor.ts";
import { partyRing } from "./tone.ts";

export type StateEntry = { division: string; name: string; code: string };

/** @return [string | null] the division of the state, territory or District whose two-letter code is given, or null */
export function divisionFor(code: string, states: StateEntry[]): string | null {
  return states.find((s) => s.code === code.toLowerCase())?.division ?? null;
}

/** @return [MapSeat[]] every member seated in the Floor's half circle, Democrats from the left, coloured by party */
export function partySeats(members: StateSeated[]): MapSeat[] {
  const ordered = seatOrder(members);
  const shape = chamberShape(ordered.length);
  const places = hemicycle(ordered.length, shape.rows, shape.seat);
  return ordered.map((m, i) => ({ ...m, initials: null, key: partyRing(m.party), answer: null, left: (places[i]!.x / 960) * 100, top: (places[i]!.y / 520) * 100 }));
}
