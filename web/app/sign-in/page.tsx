import { redirect } from "next/navigation";
import { PasskeySignIn } from "../../components/PasskeySignIn.tsx";
import { onAdminAddress } from "../../lib/site.ts";
import { viewer } from "../../lib/viewer.ts";
import { emailLink } from "./actions.ts";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ sent?: string; expired?: string }> }) {
  if (await viewer()) redirect("/");
  const { sent, expired } = await searchParams;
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
          <p>No password. We email you a link that signs you in.</p>
          <form action={emailLink}>
            <label className="field" htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" required autoComplete="email" inputMode="email" />
            <button className="primary" type="submit">Email me a sign-in link</button>
          </form>
          <PasskeySignIn />
          {!admin && <p className="small">New here? The same link sets up your account.</p>}
        </>
      )}
      {!admin && <p className="small">We never sell your information. Your address is used only to find your districts.</p>}
    </>
  );
}
