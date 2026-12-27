"use client";
import { useEffect, useState } from "react";
import { markedSignedIn } from "../lib/signed-in.ts";

/** The header's account links. A page cached for every reader is rendered knowing no reader, so the browser's marker fills them in. */
export function AccountLinks({ signedIn }: { signedIn: boolean }) {
  const [known, setKnown] = useState(signedIn);
  useEffect(() => {
    if (!signedIn && markedSignedIn(document.cookie)) setKnown(true);
  }, [signedIn]);
  return known ? <><a href="/">For you</a><a className="button" href="/you">Account</a></> : <a className="button" href="/sign-in">Sign in</a>;
}
