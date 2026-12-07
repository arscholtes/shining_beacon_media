// Who may reach the site at all: one shared password in front of everything until the site is opened on purpose.
import { describe, expect, test } from "vitest";
import { accessSettings, HEALTH_PATH, mayPass } from "../lib/access.ts";

const basic = (user: string, password: string) => `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;
const closed = accessSettings({ SITE_ACCESS: "password", SITE_PASSWORD: "correct horse: battery" });
const open = accessSettings({ SITE_ACCESS: "open" });

describe("the site's access setting", () => {
  test.each([undefined, "", "  ", "public", "Open ", "none"])("fails when SITE_ACCESS is %j, so a missing or misspelled setting never opens the site", (value) => {
    expect(() => accessSettings({ SITE_ACCESS: value, SITE_PASSWORD: "x" })).toThrow("SITE_ACCESS");
  });

  test.each([undefined, "", "   "])("fails when access is by password and SITE_PASSWORD is %j", (value) => {
    expect(() => accessSettings({ SITE_ACCESS: "password", SITE_PASSWORD: value })).toThrow("SITE_PASSWORD");
  });

  test("needs no password when the site is open", () => {
    expect(open).toEqual({ mode: "open" });
  });

  test("never puts the password in an error", () => {
    expect(() => accessSettings({ SITE_ACCESS: "locked", SITE_PASSWORD: "correct horse: battery" })).not.toThrow(/correct horse/);
  });
});

describe("a request to a site behind the password", () => {
  test.each(["/", "/admin", "/sign-in", "/_next/static/chunks/main.js", "/favicon.ico", "/up/more", "/upload"])("is refused at %s without it", (path) => {
    expect(mayPass(closed, path, null)).toBe(false);
  });

  test.each(["wrong", "correct horse: batter", "correct horse: battery ", ""])("is refused with the password %j", (password) => {
    expect(mayPass(closed, "/", basic("anyone", password))).toBe(false);
  });

  test.each(["Bearer correct horse: battery", "Basic", "Basic %%%", `Basic ${Buffer.from("no-colon").toString("base64")}`, "correct horse: battery"])("is refused with the header %j", (header) => {
    expect(mayPass(closed, "/", header)).toBe(false);
  });

  test.each(["anyone", "", "staff@example.org"])("passes with the password, whatever the user name (%j)", (user) => {
    expect(mayPass(closed, "/", basic(user, "correct horse: battery"))).toBe(true);
  });

  test("passes at the health address without it, and nowhere else", () => {
    expect(HEALTH_PATH).toBe("/up");
    expect(mayPass(closed, "/up", null)).toBe(true);
  });
});

describe("a request to an open site", () => {
  test.each(["/", "/admin", "/up"])("passes at %s with no password", (path) => {
    expect(mayPass(open, path, null)).toBe(true);
  });
});
