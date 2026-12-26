// Passkeys: a device proves it holds a key the site has the public half of. The fingerprint or face never leaves the device.
import { createHash, createSign, generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";
import { afterAll, describe, expect, test } from "vitest";
import { eraseUser, redeemLink, requestLink, sessionFor } from "../lib/db/accounts.ts";
import { sql } from "../lib/db/client.ts";
import { CHALLENGE_MINUTES, markUsed, passkeyById, passkeysOf, removePasskey } from "../lib/db/passkeys.ts";
import { finishRegistration, finishSignIn, registrationOptions, signInOptions } from "../lib/passkey.ts";
import { inRolledBackTransaction } from "./helpers/db.ts";

afterAll(() => sql.end());

const SITE = "http://localhost:3210";
const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest();

/** A stand-in for a device's secure chip: one key pair, and the two answers a browser would send for it. */
class Device {
  readonly id = b64(randomBytes(16));
  private readonly keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
  private uses = 0;

  // The public key as CBOR in COSE form: an EC2 key (1: 2) for ES256 (3: -7) on P-256 (-1: 1) with its x (-2) and y (-3).
  private cose(): Buffer {
    const jwk = this.keys.publicKey.export({ format: "jwk" });
    const coordinate = (v: string) => Buffer.concat([Buffer.from([0x58, 0x20]), Buffer.from(v, "base64url")]);
    return Buffer.concat([Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]), coordinate(jwk.x!), Buffer.from([0x22]), coordinate(jwk.y!)]);
  }

  private authData(withKey: boolean): Buffer {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++this.uses);
    // Flags: user present and verified, plus "a new key follows" when registering.
    const head = Buffer.concat([sha256("localhost"), Buffer.from([withKey ? 0x45 : 0x05]), count]);
    if (!withKey) return head;
    const id = Buffer.from(this.id, "base64url");
    return Buffer.concat([head, Buffer.alloc(16), Buffer.from([0, id.length]), id, this.cose()]);
  }

  private clientData(type: string, challenge: string, origin = SITE): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  }

  /** What the browser returns from creating a passkey, with no attestation. */
  registration(challenge: string) {
    const authData = this.authData(true);
    const text = (s: string) => Buffer.concat([Buffer.from([0x60 + s.length]), Buffer.from(s)]);
    const attestation = Buffer.concat([
      Buffer.from([0xa3]), text("fmt"), text("none"), text("attStmt"), Buffer.from([0xa0]),
      text("authData"), Buffer.from([0x58, authData.length]), authData,
    ]);
    return {
      id: this.id, rawId: this.id, type: "public-key" as const, clientExtensionResults: {},
      response: { clientDataJSON: b64(this.clientData("webauthn.create", challenge)), attestationObject: b64(attestation), transports: ["internal" as const] },
    };
  }

  /** What the browser returns from signing in with the passkey. */
  assertion(challenge: string, { signWith = this.keys.privateKey, origin = SITE }: { signWith?: KeyObject; origin?: string } = {}) {
    const authData = this.authData(false);
    const clientData = this.clientData("webauthn.get", challenge, origin);
    const signature = createSign("SHA256").update(Buffer.concat([authData, sha256(clientData)])).sign(signWith);
    return {
      id: this.id, rawId: this.id, type: "public-key" as const, clientExtensionResults: {},
      response: { clientDataJSON: b64(clientData), authenticatorData: b64(authData), signature: b64(signature) },
    };
  }
}

/** A signed-in reader, the way the emailed link makes one. */
async function reader(tx: typeof sql, email = "reader@example.org") {
  return (await sessionFor((await redeemLink(await requestLink(email, tx), tx))!, tx))!;
}

/**
 * @param column ["created_at" | "last_used_at"] which of the passkey's times
 * @return [Promise<number>] that time as stored, in whole milliseconds since 1970, which is all a Date holds
 */
async function storedMs(tx: typeof sql, id: string, column: "created_at" | "last_used_at"): Promise<number> {
  const [{ ms }] = await tx<{ ms: number }[]>`select floor(extract(epoch from ${tx(column)}) * 1000)::float8 as ms from reader.passkey where id = ${id}`;
  return ms;
}

/** A reader with a passkey on a device. */
async function readerWithPasskey(tx: typeof sql) {
  const me = await reader(tx);
  const device = new Device();
  const options = await registrationOptions(me, tx, SITE);
  expect(await finishRegistration(me.userId, device.registration(options.challenge), tx, SITE)).toBe(true);
  return { me, device };
}

describe("adding a passkey", () => {
  test("keeps the device's public key for the signed-in reader, and nothing about a fingerprint or face", () => inRolledBackTransaction(async (tx) => {
    const { me, device } = await readerWithPasskey(tx);
    expect(await passkeysOf(me.userId, tx)).toMatchObject([{ id: device.id, deviceType: "singleDevice", backedUp: false, lastUsedAt: null }]);
    const [{ columns }] = await tx<{ columns: string }[]>`
      select string_agg(column_name, ',' order by column_name) as columns from information_schema.columns where table_schema = 'reader' and table_name = 'passkey'`;
    expect(columns).toBe("backed_up,counter,created_at,device_type,id,last_used_at,public_key,transports,user_id,webauthn_user_id");
  }));

  test("asks the device for a passkey it can offer without an email being typed", () => inRolledBackTransaction(async (tx) => {
    const options = await registrationOptions(await reader(tx), tx, SITE);
    expect(options.rp.id).toBe("localhost");
    expect(options.authenticatorSelection).toMatchObject({ residentKey: "required", userVerification: "preferred" });
    // No kind of authenticator is ruled out: Touch ID, Windows Hello, a phone or a security key all qualify.
    expect(options.authenticatorSelection?.authenticatorAttachment).toBeUndefined();
  }));

  test("is refused when the answer is for a challenge another reader asked for", () => inRolledBackTransaction(async (tx) => {
    const me = await reader(tx);
    const other = await reader(tx, "other@example.org");
    const options = await registrationOptions(other, tx, SITE);
    expect(await finishRegistration(me.userId, new Device().registration(options.challenge), tx, SITE)).toBe(false);
    expect(await passkeysOf(me.userId, tx)).toEqual([]);
  }));

  test("does not offer the same device a second passkey", () => inRolledBackTransaction(async (tx) => {
    const { me, device } = await readerWithPasskey(tx);
    expect((await registrationOptions(me, tx, SITE)).excludeCredentials?.map((c) => c.id)).toEqual([device.id]);
  }));
});

describe("signing in with a passkey", () => {
  test("starts a session for the reader the passkey belongs to, with no email typed", () => inRolledBackTransaction(async (tx) => {
    const { me, device } = await readerWithPasskey(tx);
    const options = await signInOptions(tx, SITE);
    expect(options.allowCredentials ?? []).toEqual([]);
    const session = await finishSignIn(device.assertion(options.challenge), tx, SITE);
    expect(await sessionFor(session!, tx)).toEqual(me);
    const [key] = await passkeysOf(me.userId, tx);
    expect(key!.lastUsedAt).not.toBeNull();
  }));

  test("is refused when the signature was not made by the device's key", () => inRolledBackTransaction(async (tx) => {
    const { device } = await readerWithPasskey(tx);
    const options = await signInOptions(tx, SITE);
    const forged = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
    expect(await finishSignIn(device.assertion(options.challenge, { signWith: forged }), tx, SITE)).toBeNull();
  }));

  test("is refused when the same answer is sent twice", () => inRolledBackTransaction(async (tx) => {
    const { device } = await readerWithPasskey(tx);
    const answer = device.assertion((await signInOptions(tx, SITE)).challenge);
    expect(await finishSignIn(answer, tx, SITE)).not.toBeNull();
    expect(await finishSignIn(answer, tx, SITE)).toBeNull();
  }));

  test("is refused for a challenge the site never issued, or one older than five minutes", () => inRolledBackTransaction(async (tx) => {
    const { device } = await readerWithPasskey(tx);
    expect(await finishSignIn(device.assertion(b64(randomBytes(32))), tx, SITE)).toBeNull();
    expect(CHALLENGE_MINUTES).toBe(5);
    const options = await signInOptions(tx, SITE);
    await tx`update reader.passkey_challenge set expires_at = now() - interval '1 second'`;
    expect(await finishSignIn(device.assertion(options.challenge), tx, SITE)).toBeNull();
  }));

  test("is refused when it was made for another web address", () => inRolledBackTransaction(async (tx) => {
    const { device } = await readerWithPasskey(tx);
    const options = await signInOptions(tx, SITE);
    expect(await finishSignIn(device.assertion(options.challenge, { origin: "https://example.org" }), tx, SITE)).toBeNull();
  }));

  test("is refused for a passkey the site does not hold", () => inRolledBackTransaction(async (tx) => {
    await readerWithPasskey(tx);
    const options = await signInOptions(tx, SITE);
    expect(await finishSignIn(new Device().assertion(options.challenge), tx, SITE)).toBeNull();
  }));
});

describe("a reader's passkeys", () => {
  test("can be removed by that reader and by nobody else", () => inRolledBackTransaction(async (tx) => {
    const { me, device } = await readerWithPasskey(tx);
    const other = await reader(tx, "other@example.org");
    await removePasskey(other.userId, device.id, tx);
    expect(await passkeysOf(me.userId, tx)).toHaveLength(1);
    await removePasskey(me.userId, device.id, tx);
    expect(await passkeysOf(me.userId, tx)).toEqual([]);
    expect(await finishSignIn(device.assertion((await signInOptions(tx, SITE)).challenge), tx, SITE)).toBeNull();
  }));

  test("say when each was added, as a date", () => inRolledBackTransaction(async (tx) => {
    const { me, device } = await readerWithPasskey(tx);
    const [key] = await passkeysOf(me.userId, tx);
    expect(key!.createdAt).toBeInstanceOf(Date);
    expect(key!.createdAt.getTime()).toBe(await storedMs(tx, device.id, "created_at"));
  }));

  test("say when each last signed in, as a date", () => inRolledBackTransaction(async (tx) => {
    const { me, device } = await readerWithPasskey(tx);
    await markUsed(device.id, 1, tx);
    const [key] = await passkeysOf(me.userId, tx);
    expect(key!.lastUsedAt).toBeInstanceOf(Date);
    expect(key!.lastUsedAt!.getTime()).toBe(await storedMs(tx, device.id, "last_used_at"));
  }));

  test("give the same dates when one is looked up by its credential id", () => inRolledBackTransaction(async (tx) => {
    const { device } = await readerWithPasskey(tx);
    await markUsed(device.id, 1, tx);
    const key = await passkeyById(device.id, tx);
    expect(key!.createdAt.getTime()).toBe(await storedMs(tx, device.id, "created_at"));
    expect(key!.lastUsedAt!.getTime()).toBe(await storedMs(tx, device.id, "last_used_at"));
  }));

  test("and the challenges they asked for go when the account is deleted", () => inRolledBackTransaction(async (tx) => {
    const { me } = await readerWithPasskey(tx);
    await registrationOptions(me, tx, SITE);
    await eraseUser(me.userId, tx);
    const [{ left }] = await tx<{ left: number }[]>`
      select (select count(*) from reader.passkey)::int + (select count(*) from reader.passkey_challenge where user_id is not null)::int as left`;
    expect(left).toBe(0);
  }));
});
