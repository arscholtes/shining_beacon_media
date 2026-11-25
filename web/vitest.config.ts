import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

// Database tests run against TEST_DATABASE_URL from .env.local, never the database readers sign up in;
// a checkout without one has no database to test.
const localEnv = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {};
const testEnv: Record<string, string> = { ...(localEnv as Record<string, string>) };
delete testEnv.DATABASE_URL;
if (localEnv.TEST_DATABASE_URL) testEnv.DATABASE_URL = localEnv.TEST_DATABASE_URL;

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["tests/**/*.test.{ts,tsx}"],
          exclude: ["tests/**/*.db.test.{ts,tsx}"],
        },
      },
      {
        test: {
          name: "db",
          include: ["tests/**/*.db.test.{ts,tsx}"],
          // Every file shares one database.
          fileParallelism: false,
          env: testEnv,
        },
      },
    ],
  },
});
