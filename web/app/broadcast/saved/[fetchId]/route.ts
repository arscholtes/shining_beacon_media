import { savedCopy } from "../../../../lib/db/broadcast.ts";
import { savedCopyResponse } from "../../../../lib/saved.ts";

/** Our saved copy of an on-air document, by the id of the download that kept it: /broadcast/saved/107593. */
export async function GET(_request: Request, ctx: RouteContext<"/broadcast/saved/[fetchId]">): Promise<Response> {
  const id = Number((await ctx.params).fetchId);
  return savedCopyResponse(Number.isInteger(id) ? await savedCopy(id) : null);
}
