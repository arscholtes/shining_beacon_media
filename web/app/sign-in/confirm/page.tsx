import { useLink } from "../actions.ts";

// The link is used by pressing the button, not by opening the page, because mail scanners open links to check them.
export default async function Confirm({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <span className="eyebrow">Your account</span>
      <h1>Finish signing in</h1>
      <p>This signs you in on this browser for 30 days.</p>
      <form action={useLink}>
        <input type="hidden" name="token" value={token ?? ""} />
        <button className="primary" type="submit">Sign in</button>
      </form>
    </>
  );
}
