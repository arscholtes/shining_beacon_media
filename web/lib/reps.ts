// How the representatives page sorts a reader's legislators: Congress or the statehouse, by the body of their seat.

/** @return ["congress" | "statehouse"] whether a seat in the body is in Congress or a state legislature */
export function levelOf(bodyId: string): "congress" | "statehouse" {
  return bodyId.startsWith("us-") ? "congress" : "statehouse";
}
