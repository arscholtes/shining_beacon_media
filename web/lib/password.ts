// A password a reader chooses: which ones are accepted, and how one is kept and checked. The rules are NIST's
// (https://pages.nist.gov/800-63-4/sp800-63b.html) and the storage settings OWASP's
// (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

export const MIN_LENGTH = 15;
export const MAX_LENGTH = 256;

export type SignUpProblem = "email" | "short" | "long" | "common";

// The longest address a mail server accepts.
const MAX_EMAIL = 254;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

const SITE_NAMES = ["shiningbeaconmedia", "shiningbeaconmediacom", "shiningbeaconmedianet"];
const RUNS = ["0123456789", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm"];
// Kept by hand: long passwords that are widely used and that no rule below catches.
const WELL_KNOWN = new Set([
  "correcthorsebatterystaple", "correct horse battery staple", "1qaz2wsx3edc4rfv", "1qaz2wsx3edc4rfv5tgb", "zaq12wsxcde34rfv",
  "1q2w3e4r5t6y7u8i", "1q2w3e4r5t6y7u8i9o0p", "qazwsxedcrfvtgbyhn", "qwertyuiop123456", "qwerty1234567890",
  "123456789987654321", "password12345678", "password123456789", "password1234567890", "passwordpassword1",
  "administrator123", "iloveyou123456789", "thisismypassword", "mypasswordispassword", "pleasechangemenow",
]);
const LONGEST_UNIT = 8;

const repeatsAUnit = (characters: string[]) =>
  Array.from({ length: LONGEST_UNIT }, (_, i) => i + 1).some((unit) => characters.every((c, i) => c === characters[i % unit]));
const followsARun = (password: string) => RUNS.some((run) => {
  const forwards = run.repeat(Math.ceil(password.length / run.length) + 1);
  return forwards.includes(password) || [...forwards].reverse().join("").includes(password);
});

/** @return [boolean] whether the whole password is one many people use or one anybody would guess for this reader */
function isCommon(email: string, password: string): boolean {
  const lower = password.toLowerCase();
  const name = lower.replace(/[^a-z0-9]/g, "").replace(/\d+$/, "");
  return lower === email || SITE_NAMES.includes(name) || WELL_KNOWN.has(lower) || repeatsAUnit([...lower]) || followsARun(lower);
}

/**
 * @param email [string] the address the account is for
 * @param password [string] the password asked for
 * @return [SignUpProblem | null] why an account cannot be made with these, or null when it can
 */
export function signUpProblem(email: string, password: string): SignUpProblem | null {
  const address = email.trim().toLowerCase();
  if (!EMAIL.test(address) || address.length > MAX_EMAIL) return "email";
  const length = [...password.normalize("NFC")].length;
  if (length < MIN_LENGTH) return "short";
  if (length > MAX_LENGTH) return "long";
  return isCommon(address, password.normalize("NFC")) ? "common" : null;
}

const SETTINGS = { N: 2 ** 15, r: 8, p: 3 };
const KEY_BYTES = 64;

function derive(password: string, salt: Buffer, { N, r, p }: typeof SETTINGS, bytes: number): Promise<Buffer> {
  // scrypt needs 128 * N * r bytes, and Node refuses anything over its 32 MiB default unless told otherwise.
  const options: ScryptOptions = { N, r, p, maxmem: 256 * N * r };
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFC"), salt, bytes, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

/** @return [Promise<string>] what the database keeps for a password: the scrypt settings, a salt and the hash, never the password */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, SETTINGS, KEY_BYTES);
  return ["scrypt", SETTINGS.N, SETTINGS.r, SETTINGS.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/**
 * @param stored [string] what `hashPassword` returned when the password was set
 * @return [Promise<boolean>] whether this is that password
 */
export async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [, N, r, p, salt, key] = stored.split("$");
  const kept = Buffer.from(key!, "base64url");
  const given = await derive(password, Buffer.from(salt!, "base64url"), { N: Number(N), r: Number(r), p: Number(p) }, kept.length);
  return timingSafeEqual(given, kept);
}
