// The site's connection to Postgres: how long any one query may run before Postgres itself cancels it.
import { afterAll, expect, test } from "vitest";
import { sql } from "../lib/db/client.ts";

afterAll(() => sql.end());

test("every site connection carries a 10-second statement limit", async () => {
  const [row] = await sql<{ statement_timeout: string }[]>`show statement_timeout`;
  expect(row!.statement_timeout).toBe("10s");
});

test("keeps up to ten connections, more than the busiest page asks for at once", () => {
  expect(sql.options.max).toBe(10);
});
