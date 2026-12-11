"use client";

import { platformAuthenticatorIsAvailable } from "@simplewebauthn/browser";
import { useEffect, useId, useRef, useState } from "react";
import { closePasskeyOffer } from "../app/you/actions.ts";
import { makePasskey } from "./AddPasskey.tsx";
import styles from "./PasskeyOffer.module.css";

/**
 * The window that offers a passkey on this device's built-in fingerprint or face reader, drawn by the layout when a
 * sign-in that used no passkey left an offer. It opens only where the device has such a reader.
 */
export function PasskeyOffer() {
  const dialog = useRef<HTMLDialogElement>(null);
  const stop = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const boxId = useId();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    // The offer is used up when the window closes, not when it opens: ending it changes a cookie, and Next then draws the
    // layout again without the window.
    platformAuthenticatorIsAvailable().then((able) => (able ? dialog.current!.showModal() : closePasskeyOffer(false)));
  }, []);

  async function setUp() {
    setBusy(true);
    setProblem(null);
    try {
      const refused = await makePasskey(true);
      if (refused) setProblem(refused);
      else setAdded(true);
    } finally {
      setBusy(false);
    }
  }

  const close = () => dialog.current!.close();

  return (
    <dialog ref={dialog} className={styles.offer} aria-labelledby={titleId} onClose={() => closePasskeyOffer(stop.current!.checked)}>
      <h2 id={titleId}>Sign in with your fingerprint next time?</h2>
      {added ? (
        <>
          <p>Done. Next time, press <strong>Sign in with a passkey</strong> and touch the sensor.</p>
          <div className={styles.actions}><button type="button" className="primary" onClick={close}>Continue</button></div>
        </>
      ) : (
        <>
          <p>This device&apos;s fingerprint or face reader can sign you in, with no password. Your fingerprint never leaves the device; we keep a key that works only here. Set it up only on a device that&apos;s yours.</p>
          <div className={styles.actions}>
            <button type="button" className="primary" onClick={setUp} disabled={busy}>Set up fingerprint sign-in</button>
            <button type="button" onClick={close} disabled={busy}>Not now</button>
          </div>
          {problem && <div className="notice error" role="alert"><p>{problem}</p></div>}
        </>
      )}
      <div className={styles.stop}>
        <input ref={stop} type="checkbox" id={boxId} />
        <label htmlFor={boxId}>Don&apos;t ask again on this device</label>
      </div>
    </dialog>
  );
}
