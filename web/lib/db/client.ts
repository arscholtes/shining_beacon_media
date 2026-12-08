import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set: copy .env.example to .env.local and fill it in");
}

/**
 * The raw postgres.js connection; scripts call `sql.end()` when they finish.
 * Postgres cancels any statement past 10 s itself, so a query a page gave up on cannot keep running for hours.
 * It is sent as a startup parameter, which a transaction pooler refuses: production connects to the database directly.
 * Named prepared statements stay off so the same code also runs behind such a pooler.
 */
export const sql = postgres(url, { max: 10, prepare: false, connection: { statement_timeout: 10_000 } });
export const db = drizzle(sql, { schema });
