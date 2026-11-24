import { redirect } from "next/navigation";
import { ALERT_KINDS } from "../../lib/alerts.ts";
import { alertsOf, followsOf, locationOf } from "../../lib/db/reader.ts";
import { namesOf, shows } from "../../lib/db/record.ts";
import { requireViewer } from "../../lib/viewer.ts";
import { deleteAccount, signOut } from "./actions.ts";

export default async function You() {
  const { userId, email } = await requireViewer();
  if (!(await locationOf(userId)).length) redirect("/start");
  const people = await namesOf(await followsOf(userId, "person"));
  const followedShows = await followsOf(userId, "show");
  const myShows = (await shows()).filter((s) => followedShows.includes(s.id));
  const wanted = await alertsOf(userId);
  const alerts = ALERT_KINDS.filter((k) => wanted.includes(k.id));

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
