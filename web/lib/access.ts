// Who may reach the site at all: one shared password in front of everything, until the site is opened on purpose.
import { createHash, timingSafeEqual } from "node:crypto";

export type AccessSettings = { mode: "open" } | { mode: "password"; password: string };

type Env = Record<string, string | undefined>;

/** The one address that answers without the password, for the host's health check. */
export const HEALTH_PATH = "/up";

/**
 * @param env [Env] the process's settings
 * @return [AccessSettings] whether the site is open, or the password it asks for
 * @throws when SITE_ACCESS is anything but "open" or "password", or the password is missing: an unset or
 *   misspelled setting never opens the site. The error names the setting and never holds the password.
 */
export function accessSettings(env: Env = process.env): AccessSettings {
  const access = env.SITE_ACCESS;
  if (access === "open") return { mode: "open" };
  if (access !== "password") throw new Error('SITE_ACCESS must be "open" or "password"; see .env.example');
  const password = env.SITE_PASSWORD?.trim();
  if (!password) throw new Error("SITE_PASSWORD is not set, and SITE_ACCESS is password; see .env.example");
  return { mode: "password", password };
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** @return [string | null] the password in a Basic Authorization header, or null when the header is anything else */
function given(authorization: string | null): string | null {
  const [scheme, encoded, ...rest] = (authorization ?? "").split(" ");
  if (scheme !== "Basic" || !encoded || rest.length) return null;
  const decoded = Buffer.from(encoded, "base64").toString();
  const colon = decoded.indexOf(":");
  return colon === -1 ? null : decoded.slice(colon + 1);
}

/**
 * @param path [string] the request's path
 * @param authorization [string | null] the request's Authorization header
 * @return [boolean] whether the request goes on to the site. The user name is ignored. Digests are compared so the
 *   time taken says nothing about how close a wrong password was.
 */
export function mayPass(settings: AccessSettings, path: string, authorization: string | null): boolean {
  if (settings.mode === "open" || path === HEALTH_PATH) return true;
  const password = given(authorization);
  return password !== null && timingSafeEqual(digest(password), digest(settings.password));
}

export type FrontSettings = { cloudflare: boolean };

/**
 * @param env [Env] the process's settings
 * @return [FrontSettings] whether the site is served only through Cloudflare (SITE_FRONT=cloudflare) or to anyone (unset)
 * @throws when SITE_FRONT is set to anything else, so a misspelling stops the site instead of going unnoticed
 */
export function frontSettings(env: Env = process.env): FrontSettings {
  const front = env.SITE_FRONT;
  if (!front) return { cloudflare: false };
  if (front === "cloudflare") return { cloudflare: true };
  throw new Error('SITE_FRONT must be "cloudflare" or unset; see .env.example');
}

/**
 * @param site [string] the site's own address, SITE_URL
 * @param url [URL] the request's address
 * @param cfRay [string | null] the request's cf-ray header, which Cloudflare puts on every request it forwards
 * @return [string | null] where to send a request that reached the site without passing Cloudflare, or null when it
 *   goes on. Such requests skip Cloudflare's bot checks, so they are sent where those checks apply; the health
 *   address always goes on, since the host asks it from inside its own network.
 */
export function offFront(settings: FrontSettings, site: string, url: URL, cfRay: string | null): string | null {
  if (!settings.cloudflare || cfRay || url.pathname === HEALTH_PATH) return null;
  return `${site}${url.pathname}${url.search}`;
}
