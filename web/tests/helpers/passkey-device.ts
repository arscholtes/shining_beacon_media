// A stand-in for a device that holds passkeys, for tests that need one to answer the site the way a browser would.
import { createHash, createSign, generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";

/** The address the test passkeys are made for. */
export const SITE = "http://localhost:3210";
const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest();

/** A stand-in for a device's secure chip: one key pair, and the two answers a browser would send for it. */
export class Device {
  readonly id = b64(randomBytes(16));
  private readonly keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
  private uses = 0;

  // The public key as CBOR in COSE form: an EC2 key (1: 2) for ES256 (3: -7) on P-256 (-1: 1) with its x (-2) and y (-3).
  private cose(): Buffer {
    const jwk = this.keys.publicKey.export({ format: "jwk" });
    const coordinate = (v: string) => Buffer.concat([Buffer.from([0x58, 0x20]), Buffer.from(v, "base64url")]);
    return Buffer.concat([Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]), coordinate(jwk.x!), Buffer.from([0x22]), coordinate(jwk.y!)]);
  }

  private authData(withKey: boolean, verified: boolean): Buffer {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++this.uses);
    // Flags: user present (0x01), user verified (0x04) unless the device skipped its check, and "a new key follows" (0x40)
    // when registering.
    const flags = 0x01 | (verified ? 0x04 : 0) | (withKey ? 0x40 : 0);
    const head = Buffer.concat([sha256("localhost"), Buffer.from([flags]), count]);
    if (!withKey) return head;
    const id = Buffer.from(this.id, "base64url");
    return Buffer.concat([head, Buffer.alloc(16), Buffer.from([0, id.length]), id, this.cose()]);
  }

  private clientData(type: string, challenge: string, origin = SITE): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  }

  /** What the browser returns from creating a passkey, with no attestation; `verified: false` is a tap with no fingerprint or PIN. */
  registration(challenge: string, { verified = true }: { verified?: boolean } = {}) {
    const authData = this.authData(true, verified);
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

  /** What the browser returns from signing in with the passkey; `verified: false` is a tap with no fingerprint or PIN. */
  assertion(challenge: string, { signWith = this.keys.privateKey, origin = SITE, verified = true }: { signWith?: KeyObject; origin?: string; verified?: boolean } = {}) {
    const authData = this.authData(false, verified);
    const clientData = this.clientData("webauthn.get", challenge, origin);
    const signature = createSign("SHA256").update(Buffer.concat([authData, sha256(clientData)])).sign(signWith);
    return {
      id: this.id, rawId: this.id, type: "public-key" as const, clientExtensionResults: {},
      response: { clientDataJSON: b64(clientData), authenticatorData: b64(authData), signature: b64(signature) },
    };
  }
}
