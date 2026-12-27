// Behind the password, nothing the site sends may be kept by a shared cache such as Cloudflare's.
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { proxy } from "../proxy.ts";

const SITE = "http://localhost:3210";
const page = (authorization?: string) => new NextRequest(`${SITE}/votes/us-86-h-v1`, { headers: { host: "localhost:3210", ...(authorization ? { authorization } : {}) } });

describe("the cache header the proxy sets", () => {
  beforeEach(() => {
    vi.stubEnv("SITE_URL", SITE);
    vi.stubEnv("ADMIN_URL", "http://admin.localhost:3210");
    vi.stubEnv("ADMIN_STAFF", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  test("behind the password, a page it lets through is private and never stored", () => {
    vi.stubEnv("SITE_ACCESS", "password");
    vi.stubEnv("SITE_PASSWORD", "a test password for the proxy only");
    const response = proxy(page(`Basic ${btoa("anyone:a test password for the proxy only")}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  test("an open site leaves the header to the page", () => {
    vi.stubEnv("SITE_ACCESS", "open");
    expect(proxy(page()).headers.get("cache-control")).toBeNull();
  });
});
