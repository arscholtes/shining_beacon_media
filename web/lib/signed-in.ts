// The signed-in marker: no secret, only that this browser holds a session, so a page cached for every reader can still show
// a signed-in reader their own links. The session token itself stays in a cookie no script can read.
export const SIGNED_IN_COOKIE = "sbm_signed_in";

/** @return [boolean] whether a browser's cookies, as `document.cookie` gives them, carry the marker */
export function markedSignedIn(cookie: string): boolean {
  return cookie.split(/;\s*/).includes(`${SIGNED_IN_COOKIE}=1`);
}
