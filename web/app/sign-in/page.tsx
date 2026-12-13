import { redirect } from "next/navigation";
import { PasskeySignIn } from "../../components/PasskeySignIn.tsx";
import { FREE_WRONG_PASSWORDS, STOP_AFTER_WRONG } from "../../lib/db/accounts.ts";
import { linkOffered } from "../../lib/mail.ts";
import { onAdminAddress } from "../../lib/site.ts";
import { viewer } from "../../lib/viewer.ts";
import { emailLink, signInWithPassword } from "./actions.ts";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ sent?: string; expired?: string; refused?: string }> }) {
  if (await viewer()) redirect("/");
  const { sent, expired, refused } = await searchParams;
  const admin = await onAdminAddress();
  return (
    <>
      <blockquote>
        <p>A people who mean to be their own Governors, must arm themselves with the power which knowledge gives.</p>
        <span className="eyebrow">James Madison to W. T. Barry, 1822</span>
      </blockquote>
      <span className="eyebrow">{admin ? "Staff only" : "Your account"}</span>
      <h1>Sign in</h1>
      {sent ? (
        <>
          <div className="notice">
            <p><strong>Check your inbox.</strong> {admin && "If that address belongs to staff, a link is on its way. "}The link works once and expires in 15 minutes.</p>
          </div>
          <p className="small"><a href="/sign-in">Use a different email</a></p>
        </>
      ) : (
        <>
          {expired && (
            <div className="notice error"><p>That link has been used or has expired. Ask for a new one below.</p></div>
          )}
          {refused && (
            <div className="notice error">
              <p>That email and password were not accepted. After {FREE_WRONG_PASSWORDS} wrong passwords in a row, each try waits longer, up to an hour. After {STOP_AFTER_WRONG}, only a passkey or a browser you have signed in on before can get in.</p>
            </div>
          )}
          <PasskeySignIn />
          {!admin && (
            <form action={signInWithPassword}>
              <label className="field" htmlFor="email">Email address</label>
              <input id="email" name="email" type="email" required autoComplete="username" inputMode="email" />
              <label className="field" htmlFor="password">Password</label>
              <input id="password" name="password" type="password" required autoComplete="current-password" />
              <button className="primary" type="submit">Sign in</button>
            </form>
          )}
          {(admin || linkOffered()) && (
            <>
              {!admin && <div className="or">or</div>}
              <p>We email you a link that signs you in.</p>
              <form action={emailLink}>
                <label className="field" htmlFor="link-email">Email address</label>
                <input id="link-email" name="email" type="email" required autoComplete="email" inputMode="email" />
                <button className="primary" type="submit">Email me a sign-in link</button>
              </form>
            </>
          )}
          {!admin && <p className="small">New here? <a href="/sign-up">Create an account</a></p>}
        </>
      )}
      {!admin && <p className="small">We never sell your information. Your address is used only to find your districts.</p>}
    </>
  );
}
