// The host's health check: answers "ok" once the database answers, and says nothing else. The one address outside
// the site's password.
import { sql } from "../../lib/db/client.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  await sql`select 1`;
  return new Response("ok");
}
