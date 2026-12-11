// Adding a passkey and signing in with one. The checking of what a device sends is SimpleWebAuthn's:
// https://simplewebauthn.dev/docs/packages/server and https://simplewebauthn.dev/docs/advanced/passkeys
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type AuthenticatorTransport, type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { startSession, type Session } from "./db/accounts.ts";
import { sql } from "./db/client.ts";
import { keepChallenge, markUsed, passkeyById, passkeysOf, savePasskey, useChallenge } from "./db/passkeys.ts";

type Sql = typeof sql;

const RP_NAME = "Shining Beacon Media";

/** The address a passkey is bound to. One made on localhost works only on localhost. */
function siteUrl(): string {
  const site = process.env.SITE_URL;
  if (!site) throw new Error("SITE_URL is not set; see .env.example");
  return site;
}

const transportsOf = (list: string[]) => list as AuthenticatorTransport[];
// One handle per account, as WebAuthn intends; it is our own random account id, never the email.
const handleOf = (userId: string) => new TextEncoder().encode(userId);
const challengeIn = (clientDataJSON: string): string => JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8")).challenge;

/**
 * @param reader [Session] the signed-in reader adding a passkey
 * @param thisDevice [boolean] ask for the device's built-in fingerprint or face reader and nothing else
 * @return [Promise<PublicKeyCredentialCreationOptionsJSON>] what the browser needs to ask the device for a new passkey
 */
export async function registrationOptions(reader: Session, q: Sql = sql, site = siteUrl(),
                                          { thisDevice = false }: { thisDevice?: boolean } = {}): Promise<PublicKeyCredentialCreationOptionsJSON> {
  const held = await passkeysOf(reader.userId, q);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME, rpID: new URL(site).hostname, userName: reader.email, userID: handleOf(reader.userId), attestationType: "none",
    excludeCredentials: held.map((k) => ({ id: k.id, transports: transportsOf(k.transports) })),
    // Discoverable, so sign-in needs no email typed. The site tells readers a fingerprint, face or PIN signs them in, so the
    // device must check who is holding it. Otherwise no authenticator kind is ruled out.
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    // The library sends this as the client-device hint plus the platform attachment, which hides every other kind.
    preferredAuthenticatorType: thisDevice ? "localDevice" : undefined,
  });
  await keepChallenge(options.challenge, reader.userId, q);
  return options;
}

/** @return [Promise<boolean>] whether the device's answer was accepted and its passkey kept for this reader */
export async function finishRegistration(userId: string, response: RegistrationResponseJSON, q: Sql = sql, site = siteUrl()): Promise<boolean> {
  const challenge = challengeIn(response.response.clientDataJSON);
  const asked = await useChallenge(challenge, q);
  if (asked?.userId !== userId) return false;
  const origin = new URL(site);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response, expectedChallenge: challenge, expectedOrigin: origin.origin, expectedRPID: origin.hostname, requireUserVerification: true,
    });
  } catch (error) {
    // A device's answer that does not check out is a refusal, not a fault; the library reports every such case by throwing.
    console.warn(`passkey registration refused: ${(error as Error).message}`);
    return false;
  }
  if (!verification.verified) return false;
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  await savePasskey({
    id: credential.id, userId, publicKey: credential.publicKey, webauthnUserId: Buffer.from(handleOf(userId)).toString("base64url"), counter: credential.counter,
    deviceType: credentialDeviceType, backedUp: credentialBackedUp, transports: credential.transports ?? [],
  }, q);
  return true;
}

/** @return [Promise<PublicKeyCredentialRequestOptionsJSON>] what the browser needs to ask the device to sign in, with no reader named */
export async function signInOptions(q: Sql = sql, site = siteUrl()): Promise<PublicKeyCredentialRequestOptionsJSON> {
  const options = await generateAuthenticationOptions({ rpID: new URL(site).hostname, userVerification: "required", allowCredentials: [] });
  await keepChallenge(options.challenge, null, q);
  return options;
}

/** @return [Promise<string | null>] a session token for the reader the passkey belongs to, or null when the answer is refused */
export async function finishSignIn(response: AuthenticationResponseJSON, q: Sql = sql, site = siteUrl()): Promise<string | null> {
  const challenge = challengeIn(response.response.clientDataJSON);
  const asked = await useChallenge(challenge, q);
  if (!asked || asked.userId !== null) return null;
  const key = await passkeyById(response.id, q);
  if (!key) return null;
  const origin = new URL(site);
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response, expectedChallenge: challenge, expectedOrigin: origin.origin, expectedRPID: origin.hostname, requireUserVerification: true,
      credential: { id: key.id, publicKey: new Uint8Array(key.publicKey), counter: key.counter, transports: transportsOf(key.transports) },
    });
  } catch (error) {
    // As above: a signature, origin or counter that does not check out arrives as a throw and means "refused".
    console.warn(`passkey sign-in refused: ${(error as Error).message}`);
    return null;
  }
  if (!verification.verified) return null;
  await markUsed(key.id, verification.authenticationInfo.newCounter, q);
  return startSession(key.userId, q);
}
