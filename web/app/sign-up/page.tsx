import { redirect } from "next/navigation";
import { MAX_LENGTH, MIN_LENGTH } from "../../lib/password.ts";
import { viewer } from "../../lib/viewer.ts";
import { signUp } from "./actions.ts";

const PROBLEMS: Record<string, string> = {
  email: "That does not look like an email address.",
  short: `Use at least ${MIN_LENGTH} characters. A few words in a row will do, and so will a password your device suggests.`,
  long: `Use at most ${MAX_LENGTH} characters.`,
  common: "That password is easy to guess: your own address, the site's name, the same keys repeated or in a row, or a password many people use. Choose another.",
  taken: "An account cannot be made with that address here. If it is yours, sign in.",
};

export default async function SignUp({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  if (await viewer()) redirect("/");
  const { problem } = await searchParams;
  return (
    <>
      <span className="eyebrow">Your account</span>
      <h1>Create an account</h1>
      {problem && PROBLEMS[problem] && <div className="notice error" role="alert"><p>{PROBLEMS[problem]}</p></div>}
      <form action={signUp}>
        <label className="field" htmlFor="email">Email address</label>
        <input id="email" name="email" type="email" required autoComplete="username" inputMode="email" />
        <label className="field" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required autoComplete="new-password" minLength={MIN_LENGTH} />
        <p className="small">At least {MIN_LENGTH} characters. Any characters, with no rules about symbols or capitals.</p>
        <button className="primary" type="submit">Create my account</button>
      </form>
      <p className="small">
        Your email is only the name you sign in with. We send nothing to it yet, so a forgotten password cannot be reset.
        After this step you can add a passkey, and your fingerprint signs you in from then on.
      </p>
      <p className="small">Already have an account? <a href="/sign-in">Sign in</a></p>
      <p className="small">We never sell your information.</p>
    </>
  );
}
