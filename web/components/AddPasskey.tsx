"use client";

import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { addPasskey, passkeyOptions } from "../app/you/actions.ts";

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
      const answer = await startRegistration({ optionsJSON: await passkeyOptions() });
      if (!(await addPasskey(answer)).added) setProblem("This device's passkey was not accepted. Nothing was saved.");
    } catch (error) {
      // NotAllowedError is a cancel; InvalidStateError means this device already has a passkey for the account.
      if (error instanceof Error && error.name === "NotAllowedError") setProblem("No passkey was added.");
      else if (error instanceof Error && error.name === "InvalidStateError") setProblem("This device already has a passkey for your account.");
      else throw error;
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
