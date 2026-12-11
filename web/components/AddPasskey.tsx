"use client";

import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { addPasskey, passkeyOptions } from "../app/you/actions.ts";

/**
 * Asks this device for a passkey for the signed-in reader and keeps it.
 * @param thisDevice [boolean] ask for the device's built-in fingerprint or face reader and nothing else
 * @return [Promise<string | null>] a sentence for the reader when no passkey was added, or null when one was
 */
export async function makePasskey(thisDevice = false): Promise<string | null> {
  try {
    const answer = await startRegistration({ optionsJSON: await passkeyOptions(thisDevice) });
    return (await addPasskey(answer)).added ? null : "This device's passkey was not accepted. Nothing was saved.";
  } catch (error) {
    // NotAllowedError is a cancel; InvalidStateError means this device already has a passkey for the account.
    if (error instanceof Error && error.name === "NotAllowedError") return "No passkey was added.";
    if (error instanceof Error && error.name === "InvalidStateError") return "This device already has a passkey for your account.";
    throw error;
  }
}

/** Makes a passkey on this device for the signed-in reader. Shown only where the browser can do it. */
export function AddPasskey() {
  // Unknown until the page runs in the browser, so nothing is claimed about it before then.
  const [able, setAble] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setAble(browserSupportsWebAuthn()), []);
  if (able === null) return null;
  if (!able) return <p className="small">This browser cannot use passkeys.</p>;

  async function add() {
    setBusy(true);
    setProblem(null);
    try {
      setProblem(await makePasskey());
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={add} disabled={busy}>Add a passkey for this device</button>
      {problem && <div className="notice error" role="alert"><p>{problem}</p></div>}
    </>
  );
}
