// The website's one database client returns Postgres's types the way postgres.js documents them, so a query's declared
// types are the ones it gets. Handing this client to another library that rewrites its parsers breaks these tests first.
import { afterAll, describe, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

describe("the database client", () => {
  test("returns a timestamp as a Date", async () => {
    const [{ at }] = await sql<{ at: Date }[]>`select now() as at`;
    expect(at).toBeInstanceOf(Date);
  });

  test("returns an object written to a JSON column as that same object", () => inRolledBackTransaction(async (tx) => {
    const draft = { headline: "The House says yes", sources: [{ url: "https://example.org/roll010.xml" }] };
    const [{ back }] = await tx<{ back: unknown }[]>`select ${tx.json(draft)}::jsonb as back`;
    expect(back).toEqual(draft);
  }));
});
