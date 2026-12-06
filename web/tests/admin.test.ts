// The admin: who may open it, which address it answers on, and the infrastructure links it shows.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { adminAccess, adminLinks, adminSettings, hostRule, linkMayBeSent, parseLinks, siteOn } from "../lib/admin.ts";

const env = { SITE_URL: "https://shiningbeaconmedia.com", ADMIN_URL: "https://admin.shiningbeacon.net", ADMIN_STAFF: "Editor@Example.org, second@example.org" };
const settings = adminSettings(env);
const staff = { userId: "u1", email: "editor@example.org" };
const reader = { userId: "u2", email: "reader@example.org" };

describe("the admin's settings", () => {
  test("give its host and the staff's addresses, lower-cased", () => {
    expect(settings).toEqual({ site: "https://shiningbeaconmedia.com", admin: "https://admin.shiningbeacon.net", host: "admin.shiningbeacon.net", staff: ["editor@example.org", "second@example.org"] });
  });

  test.each(["SITE_URL", "ADMIN_URL"])("fail when %s is missing", (name) => {
    expect(() => adminSettings({ ...env, [name]: "" })).toThrow(name);
  });

  test.each(["", undefined, " , "])("name no staff when ADMIN_STAFF is %j, so the admin opens for nobody", (value) => {
    const closed = adminSettings({ ...env, ADMIN_STAFF: value });
    expect(closed.staff).toEqual([]);
    expect(adminAccess(closed, "admin.shiningbeacon.net", staff)).toBe("not-found");
    expect(linkMayBeSent(closed, "admin.shiningbeacon.net", staff.email)).toBe(false);
  });

  test("fail when the admin and the public site share an address", () => {
    expect(() => adminSettings({ ...env, ADMIN_URL: "https://shiningbeaconmedia.com" })).toThrow("ADMIN_URL");
  });
});

describe("an admin page", () => {
  test("sends a signed-out visitor to sign in", () => {
    expect(adminAccess(settings, "admin.shiningbeacon.net", null)).toBe("sign-in");
  });

  test("is not found for a signed-in reader who is not staff", () => {
    expect(adminAccess(settings, "admin.shiningbeacon.net", reader)).toBe("not-found");
  });

  test("opens for a member of staff", () => {
    expect(adminAccess(settings, "admin.shiningbeacon.net", staff)).toBe("open");
  });

  test.each(["shiningbeaconmedia.com", "www.shiningbeaconmedia.com", "evil.example", null])("is not found on %s, even for staff", (host) => {
    expect(adminAccess(settings, host, staff)).toBe("not-found");
  });
});

describe("a request", () => {
  test.each(["/admin", "/admin/anything", "/sign-in", "/sign-in/confirm"])("for %s passes on the admin's address", (path) => {
    expect(hostRule(settings, "admin.shiningbeacon.net", path)).toBe("pass");
  });

  test.each(["/", "/floor", "/you", "/members/A000382", "/adminx"])("for the reader page %s on the admin's address goes to the admin", (path) => {
    expect(hostRule(settings, "admin.shiningbeacon.net", path)).toBe("to-admin");
  });

  test.each(["/admin", "/admin/anything"])("for %s on the public address is not found", (path) => {
    expect(hostRule(settings, "shiningbeaconmedia.com", path)).toBe("not-found");
  });

  test.each(["/", "/floor", "/sign-in", "/adminx"])("for %s on the public address passes", (path) => {
    expect(hostRule(settings, "shiningbeaconmedia.com", path)).toBe("pass");
  });
});

describe("signing in", () => {
  test("uses the admin's own address there, so a passkey made for the admin works nowhere else", () => {
    expect(siteOn(settings, "admin.shiningbeacon.net")).toBe("https://admin.shiningbeacon.net");
    expect(siteOn(settings, "shiningbeaconmedia.com")).toBe("https://shiningbeaconmedia.com");
  });

  test("emails a link on the admin's address to staff only", () => {
    expect(linkMayBeSent(settings, "admin.shiningbeacon.net", " Editor@example.org")).toBe(true);
    expect(linkMayBeSent(settings, "admin.shiningbeacon.net", "reader@example.org")).toBe(false);
  });

  test("emails a link on the public address to anyone", () => {
    expect(linkMayBeSent(settings, "shiningbeaconmedia.com", "reader@example.org")).toBe(true);
  });
});

describe("the infrastructure links", () => {
  test("are exactly the ones in the settings file", () => {
    const file = JSON.parse(readFileSync(new URL("../admin-links.json", import.meta.url), "utf8"));
    expect(adminLinks()).toEqual(file);
    expect(adminLinks().length).toBeGreaterThan(0);
  });

  test.each([
    ["a password", "https://user:secret@example.com/"],
    ["a query, where tokens travel", "https://example.com/?token=abc"],
    ["plain http", "http://example.com/"],
  ])("refuse an address carrying %s", (_what, url) => {
    expect(() => parseLinks([{ group: "Hosting", name: "Example", url }])).toThrow("Example");
  });

  test("refuse a link with a part missing", () => {
    expect(() => parseLinks([{ group: "Hosting", url: "https://example.com/" }])).toThrow("name");
  });
});
