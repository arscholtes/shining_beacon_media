// Getting a sign-in link to a reader. No mail provider is chosen yet, so the only delivery is the server's terminal.

type Env = Record<string, string | undefined>;

/**
 * @return [boolean] whether the public sign-in page offers the emailed link. On the live site a link written to the
 *   server's terminal reaches no reader, so the page does not offer one.
 */
export function linkOffered(env: Env = process.env): boolean {
  return !(env.MAIL_DELIVERY === "console" && env.NODE_ENV === "production");
}

/**
 * @param email [string] who the link is for
 * @param link [string] the address that signs them in
 * @throws when MAIL_DELIVERY names no way to deliver, so a reader is never told to check an inbox nothing was sent to
 */
export async function sendSignInLink(email: string, link: string): Promise<void> {
  if (process.env.MAIL_DELIVERY !== "console") {
    throw new Error("MAIL_DELIVERY is not set to a way of sending mail; see .env.example");
  }
  console.log(`\nSign-in link for ${email} (works once, for 15 minutes):\n${link}\n`);
}
