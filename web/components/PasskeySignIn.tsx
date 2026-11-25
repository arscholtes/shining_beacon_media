"use client";

import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { passkeySignInOptions, signInWithPasskey } from "../app/sign-in/actions.ts";

/** Signs in with a passkey this device holds. Shown only where the browser can do it. */
export function PasskeySignIn() {
  const [able, setAble] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setAble(browserSupportsWebAuthn()), []);
  if (!able) return null;

  async function signIn() {
    setBusy(true);
    setProblem(null);
    try {
      const answer = await startAuthentication({ optionsJSON: await passkeySignInOptions() });
      const result = await signInWithPasskey(answer);
      if (result?.refused) setProblem(result.refused);
    } catch (error) {
      // The browser throws NotAllowedError when the reader cancels or has no passkey here; that is not a fault.
      if (error instanceof Error && error.name === "NotAllowedError") setProblem("No passkey was used. If this device has none for this site, use the emailed link.");
      else throw error;
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="or">or</div>
      <button type="button" className="wide-button" onClick={signIn} disabled={busy}>Sign in with a passkey</button>
      {problem && <div className="notice error" role="alert"><p>{problem}</p></div>}
    </>
  );
}
