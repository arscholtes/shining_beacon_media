import { redirect } from "next/navigation";
import { ALERT_KINDS } from "../../lib/alerts.ts";
import { AddPasskey } from "../../components/AddPasskey.tsx";
import { passkeysOf } from "../../lib/db/passkeys.ts";
import { alertsOf, followsOf, locationOf } from "../../lib/db/reader.ts";
import { namesOf, shows } from "../../lib/db/record.ts";
import { requireViewer } from "../../lib/viewer.ts";
import { deleteAccount, forgetPasskey, signOut } from "./actions.ts";

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function You() {
  const { userId, email } = await requireViewer();
  if (!(await locationOf(userId)).length) redirect("/start");
  const people = await namesOf(await followsOf(userId, "person"));
  const followedShows = await followsOf(userId, "show");
  const myShows = (await shows()).filter((s) => followedShows.includes(s.id));
  const wanted = await alertsOf(userId);
  const alerts = ALERT_KINDS.filter((k) => wanted.includes(k.id));
  const passkeys = await passkeysOf(userId);

  return (
    <>
      <span className="eyebrow">Signed in as {email}</span>
      <h1>Your page</h1>
      <h2>People you follow</h2>
      {people.length ? <ul className="plain">{people.map((p) => <li key={p.id}>{p.name}</li>)}</ul> : <p className="small">No one yet.</p>}
      <h2>Alerts you asked for</h2>
      {alerts.length ? <ul className="plain">{alerts.map((a) => <li key={a.id}>{a.label}</li>)}</ul> : <p className="small">None. We will not interrupt you.</p>}
      <h2>Shows you follow</h2>
      {myShows.length ? <ul className="plain">{myShows.map((s) => <li key={s.id}>{s.name}</li>)}</ul> : <p className="small">None yet.</p>}
      <h2>Passkeys</h2>
      <p className="small">Sign in with this device's fingerprint, face or PIN. The site keeps a public key; your fingerprint never leaves the device.</p>
      {passkeys.length ? (
        <ul className="plain passkeys">
          {passkeys.map((k) => (
            <li key={k.id}>
              <span>Added {DAY.format(k.createdAt)} · {k.deviceType === "multiDevice" ? "synced across your devices" : "this device only"}
                {k.lastUsedAt ? ` · last used ${DAY.format(k.lastUsedAt)}` : ""}</span>
              <form action={forgetPasskey}><input type="hidden" name="id" value={k.id} /><button type="submit">Remove</button></form>
            </li>
          ))}
        </ul>
      ) : <p className="small">None yet.</p>}
      <AddPasskey />
      <div className="row">
        <a className="button" href="/start?step=1">Change these</a>
        <form action={signOut}><button type="submit">Sign out</button></form>
      </div>
      <details>
        <summary>Delete my account</summary>
        <p className="small">This removes your email address, your districts, and everything you follow. It cannot be undone.</p>
        <form action={deleteAccount}><button className="danger" type="submit">Yes, delete my account</button></form>
      </details>
    </>
  );
}
