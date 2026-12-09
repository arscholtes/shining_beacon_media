// A password a reader chooses: how long it may be, which ones are refused, how it is kept, and who may have one.
import { describe, expect, test } from "vitest";
import { adminSettings, hostRule, mayUsePassword } from "../lib/admin.ts";
import { linkOffered } from "../lib/mail.ts";
import { hashPassword, MAX_LENGTH, MIN_LENGTH, passwordMatches, signUpProblem } from "../lib/password.ts";

const READER = "reader@example.org";
const GOOD = "vexing-Cobalt-harbor-93";

describe("a new password", () => {
  test("is 15 to 256 characters", () => {
    expect([MIN_LENGTH, MAX_LENGTH]).toEqual([15, 256]);
    expect(signUpProblem(READER, "k7#Qw9!pZr2@Lm")).toBe("short");
    expect(signUpProblem(READER, "k7#Qw9!pZr2@Lm4")).toBeNull();
    expect(signUpProblem(READER, GOOD.repeat(20).slice(0, 255) + "!")).toBeNull();
    expect(signUpProblem(READER, GOOD.repeat(20).slice(0, 256) + "!")).toBe("long");
  });

  test("is measured in characters, not in the bytes or code units that hold them", () => {
    expect(signUpProblem(READER, "🗽🦅🔔📜⚖️🏛️🗳️🇺🇸")).toBe("short");
    expect(signUpProblem(READER, "🗽🦅🔔📜🏛🗳🎆🎇🧨🪶🖋📯🕯🗝🪙")).toBeNull();
  });

  test("needs no mix of letters, digits and symbols", () => {
    expect(signUpProblem(READER, "plain lowercase words here")).toBeNull();
  });

  test.each([
    ["the reader's own address", "reader@example.org"],
    ["the reader's address in capitals", "READER@EXAMPLE.ORG"],
    ["the site's name", "Shining Beacon Media"],
    ["the site's name with digits after it", "shiningbeaconmedia2026"],
    ["the site's address", "shiningbeaconmedia.com"],
    ["one character repeated", "aaaaaaaaaaaaaaaa"],
    ["a short unit repeated", "abc123abc123abc123"],
    ["a short unit repeated and cut off", "passwordpasswordpa"],
    ["a run of digits", "1234567890123456"],
    ["a run of digits backwards", "9876543210987654"],
    ["a run of the alphabet", "abcdefghijklmnopq"],
    ["a run along the keyboard", "QWERTYUIOPASDFGH"],
    ["a well-known long password", "correcthorsebatterystaple"],
    ["a well-known keyboard walk", "1qaz2wsx3edc4rfv"],
  ])("is refused when it is %s", (_, password) => {
    expect(signUpProblem(READER, password)).toBe("common");
  });

  test("is compared whole: a refused password inside a longer one is not refused", () => {
    expect(signUpProblem(READER, "correcthorsebatterystaple and a walrus")).toBeNull();
  });

  test("is refused for an address that is not one", () => {
    for (const email of ["", "reader", "reader@", "@example.org", "a b@example.org", `${"x".repeat(250)}@example.org`]) {
      expect(signUpProblem(email, GOOD), email).toBe("email");
    }
  });
});

describe("a stored password", () => {
  test("checks out with its own password and with no other", async () => {
    const stored = await hashPassword(GOOD);
    expect(await passwordMatches(GOOD, stored)).toBe(true);
    expect(await passwordMatches(GOOD + "x", stored)).toBe(false);
    expect(await passwordMatches("", stored)).toBe(false);
  });

  test("does not hold the password, and differs each time the same password is stored", async () => {
    const [first, second] = [await hashPassword(GOOD), await hashPassword(GOOD)];
    expect(first).not.toContain(GOOD);
    expect(first).not.toBe(second);
  });

  test("names the scrypt settings it was made with: N=2^15, r=8, p=3", async () => {
    expect((await hashPassword(GOOD)).split("$").slice(0, 4)).toEqual(["scrypt", "32768", "8", "3"]);
  });

  test("treats two ways of typing the same letter as one password", async () => {
    const stored = await hashPassword("café-on-the-corner-é".normalize("NFC"));
    expect(await passwordMatches("café-on-the-corner-é".normalize("NFD"), stored)).toBe(true);
  });
});

describe("who may have a password", () => {
  const settings = adminSettings({ SITE_URL: "https://example.org", ADMIN_URL: "https://staff.example.org", ADMIN_STAFF: "boss@example.org" });

  test("is every reader, and never a member of staff", () => {
    expect(mayUsePassword(settings, "reader@example.org")).toBe(true);
    expect(mayUsePassword(settings, "boss@example.org")).toBe(false);
    expect(mayUsePassword(settings, " Boss@Example.org ")).toBe(false);
  });

  test("is nobody on the admin's address, where creating an account is not a page", () => {
    expect(hostRule(settings, "staff.example.org", "/sign-up")).toBe("to-admin");
    expect(hostRule(settings, "example.org", "/sign-up")).toBe("pass");
  });
});

describe("the emailed sign-in link", () => {
  test("is offered on the public site except where it would reach only the live server's log", () => {
    expect(linkOffered({ MAIL_DELIVERY: "console", NODE_ENV: "production" })).toBe(false);
    expect(linkOffered({ MAIL_DELIVERY: "console", NODE_ENV: "development" })).toBe(true);
    expect(linkOffered({ MAIL_DELIVERY: "console", NODE_ENV: "test" })).toBe(true);
  });
});
