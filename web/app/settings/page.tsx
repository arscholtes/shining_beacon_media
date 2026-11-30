import { ALERT_KINDS } from "../../lib/alerts.ts";
import { placesOf } from "../../lib/db/foryou.ts";
import { alertsOf, followsOf, locationOf } from "../../lib/db/reader.ts";
import { namesOf, shows } from "../../lib/db/record.ts";
import { requireViewer } from "../../lib/viewer.ts";
import styles from "../search/tools.module.css";

/** Settings, built to the Settings design board: the reader's districts, follows, alerts and shows, each changed through
 * the onboarding step that set it, and the account itself on the reader's own page. */
export default async function SettingsPage() {
  const { userId, email } = await requireViewer();
  const [divisions, people, wanted, followed, lineup] = await Promise.all([
    locationOf(userId), followsOf(userId, "person"), alertsOf(userId), followsOf(userId, "show"), shows(),
  ]);
  const [places, names] = await Promise.all([placesOf(divisions), namesOf(people)]);
  const rows: [string, string, string[], string][] = [
    ["loc-h", "Your location", places.map((p) => p.name), "/start?step=1"],
    ["ppl-h", "People you follow", names.map((n) => n.name), "/start?step=2"],
    ["al-h", "Alerts", ALERT_KINDS.filter((k) => wanted.includes(k.id)).map((k) => k.label), "/start?step=3"],
    ["sh-h", "Shows you follow", lineup.filter((s) => followed.includes(s.id)).map((s) => s.name), "/start?step=4"],
  ];
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow">Signed in as {email}</span>
        <h1>Settings</h1>
        <p className="lead">We keep your districts, not your street address.</p>
      </header>
      {rows.map(([id, title, items, change]) => (
        <section key={id} aria-labelledby={id} className="member-section">
          <div className="section-head"><h2 id={id}>{title}</h2></div>
          <div className={styles.setting}>
            {items.length > 0 ? <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul> : <p className="small">None yet.</p>}
            <a className="button" href={change}>Change</a>
          </div>
        </section>
      ))}
      <section aria-labelledby="acct-h" className="member-section">
        <div className="section-head"><h2 id="acct-h">Passkeys and your account</h2></div>
        <div className={styles.setting}><p className="small">Add or remove passkeys, sign out, or delete your account.</p><a className="button" href="/you">Open</a></div>
      </section>
    </div>
  );
}
