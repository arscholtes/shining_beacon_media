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
