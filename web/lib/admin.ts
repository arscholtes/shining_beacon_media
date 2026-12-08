// The admin: the staff-only part of the site, which answers on its own address. Who may open it, which requests
// each address takes, and the infrastructure links its front page shows.
import links from "../admin-links.json" with { type: "json" };
import type { Session } from "./db/accounts.ts";

export type AdminSettings = { site: string; admin: string; host: string; staff: string[] };
export type AdminLink = { group: string; name: string; url: string };

type Env = Record<string, string | undefined>;

const required = (env: Env, name: string): string => {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is not set; see .env.example`);
  return value;
};
const hostOf = (host: string | null) => host?.toLowerCase() ?? null;

/**
 * @param env [Env] the process's settings
 * @return [AdminSettings] the public site's address, the admin's address and host, and the staff's sign-in addresses
 * @throws when an address is missing or the two share a host. An empty staff list is allowed: the admin then opens for nobody.
 */
export function adminSettings(env: Env = process.env): AdminSettings {
  const site = required(env, "SITE_URL");
  const admin = required(env, "ADMIN_URL");
  const staff = (env.ADMIN_STAFF ?? "").split(",").map((address) => address.trim().toLowerCase()).filter(Boolean);
  const host = new URL(admin).host;
  if (host === new URL(site).host) throw new Error("ADMIN_URL must be a different address from SITE_URL; see .env.example");
  return { site, admin, host, staff };
}

const onAdmin = (settings: AdminSettings, host: string | null) => hostOf(host) === settings.host;
const isStaff = (settings: AdminSettings, email: string) => settings.staff.includes(email.trim().toLowerCase());

/**
 * @param host [string | null] the Host header of the request
 * @param viewer [Session | null] who is signed in
 * @return ["open" | "sign-in" | "not-found"] what an admin page does for this request
 */
export function adminAccess(settings: AdminSettings, host: string | null, viewer: Session | null): "open" | "sign-in" | "not-found" {
  if (!onAdmin(settings, host)) return "not-found";
  if (!viewer) return "sign-in";
  return isStaff(settings, viewer.email) ? "open" : "not-found";
}

const isAdminPath = (path: string) => path === "/admin" || path.startsWith("/admin/");
const isSignInPath = (path: string) => path === "/sign-in" || path.startsWith("/sign-in/");

/**
 * @param path [string] the request's path
 * @return ["pass" | "to-admin" | "not-found"] what happens to a request before any page runs: the admin's address
 *   serves only the admin and sign-in, and no other address serves the admin
 */
export function hostRule(settings: AdminSettings, host: string | null, path: string): "pass" | "to-admin" | "not-found" {
  if (onAdmin(settings, host)) return isAdminPath(path) || isSignInPath(path) ? "pass" : "to-admin";
  return isAdminPath(path) ? "not-found" : "pass";
}

/** @return [string] the address sign-in links and passkeys belong to for a request on this host */
export function siteOn(settings: AdminSettings, host: string | null): string {
  return onAdmin(settings, host) ? settings.admin : settings.site;
}

/** @return [boolean] whether a sign-in link may be emailed: to anyone on the public site, to staff only on the admin */
export function linkMayBeSent(settings: AdminSettings, host: string | null, email: string): boolean {
  return !onAdmin(settings, host) || isStaff(settings, email);
}

/**
 * @return [boolean] whether an address may have a password. Staff may not: nothing proves who types an address when an
 *   account is made, so a password on a staff address would open the admin to whoever chose it.
 */
export function mayUsePassword(settings: AdminSettings, email: string): boolean {
  return !isStaff(settings, email);
}

/**
 * @param entries [unknown[]] the settings file's contents
 * @return [AdminLink[]] the links, checked
 * @throws when a link lacks a part, or its address is not plain https with no sign-in details or query
 */
export function parseLinks(entries: unknown[]): AdminLink[] {
  return entries.map((entry) => {
    const { group, name, url } = entry as Partial<AdminLink>;
    for (const [part, value] of Object.entries({ group, name, url })) {
      if (typeof value !== "string" || !value) throw new Error(`an admin link has no ${part}: ${JSON.stringify(entry)}`);
    }
    const address = new URL(url!);
    if (address.protocol !== "https:" || address.username || address.password || address.search) {
      throw new Error(`the admin link ${name} must be an https address with no sign-in details or query`);
    }
    return { group: group!, name: name!, url: url! };
  });
}

/** @return [AdminLink[]] the infrastructure links in admin-links.json */
export function adminLinks(): AdminLink[] {
  return parseLinks(links);
}
