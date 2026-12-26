// The site's connection to Postgres: how long any one query may run before Postgres itself cancels it, and that it
// returns Postgres's types the way postgres.js documents them. Handing this client to a library that rewrites its
// parsers breaks the type tests first.
import { afterAll, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

test("every site connection carries a 10-second statement limit", async () => {
  const [row] = await sql<{ statement_timeout: string }[]>`show statement_timeout`;
  expect(row!.statement_timeout).toBe("10s");
});

test("keeps up to ten connections, more than the busiest page asks for at once", () => {
  expect(sql.options.max).toBe(10);
});

test("returns a timestamp as a Date", async () => {
  const [{ at }] = await sql<{ at: Date }[]>`select now() as at`;
  expect(at).toBeInstanceOf(Date);
});

test("returns an object written to a JSON column as that same object", () => inRolledBackTransaction(async (tx) => {
  const draft = { headline: "The House says yes", sources: [{ url: "https://example.org/roll010.xml" }] };
  const [{ back }] = await tx<{ back: unknown }[]>`select ${tx.json(draft)}::jsonb as back`;
  expect(back).toEqual(draft);
}));
