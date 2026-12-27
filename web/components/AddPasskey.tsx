"use client";

import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { unstable_rethrow } from "next/navigation";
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
    // A redirect to sign-in, when the session has ended, is Next's to carry out, not a failure to report.
    unstable_rethrow(error);
    // NotAllowedError is a cancel; InvalidStateError means this device already has a passkey for the account;
    // ConstraintError means it has no fingerprint, face or PIN to check who is holding it, which the site requires.
    if (error instanceof Error && error.name === "NotAllowedError") return "No passkey was added.";
    if (error instanceof Error && error.name === "InvalidStateError") return "This device already has a passkey for your account.";
    if (error instanceof Error && error.name === "ConstraintError") return "This device can't check who is holding it with a fingerprint, face or PIN, so it can't hold a passkey for this site.";
    // Anything else is logged and told to the reader instead of thrown: thrown past a click handler, it reaches nobody.
    console.error("passkey not added", error);
    return "Something went wrong and no passkey was added. Try again later.";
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
