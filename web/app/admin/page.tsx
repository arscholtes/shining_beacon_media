import { AddPasskey } from "../../components/AddPasskey.tsx";
import { adminLinks } from "../../lib/admin.ts";
import { reviewsWaiting, sourceHealth, storeBytes } from "../../lib/db/admin.ts";
import { chamberStatuses } from "../../lib/db/home.ts";
import { passkeysOf } from "../../lib/db/passkeys.ts";
import { statusLine } from "../../lib/floor.ts";
import { requireStaff } from "../../lib/site.ts";
import styles from "./admin.module.css";

const WHEN = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const gigabytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/** The admin's front page: where the record stands, how each source's last request went, and the infrastructure links. */
export default async function AdminHome() {
  const staff = await requireStaff();
  const [chambers, waiting, bytes, sources, passkeys] = await Promise.all([
    chamberStatuses(), reviewsWaiting(), storeBytes(), sourceHealth(), passkeysOf(staff.userId),
  ]);
  const links = adminLinks();
  const groups = [...new Set(links.map((l) => l.group))];
  const failing = sources.filter((s) => s.failed).length;
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow gold">Staff only</span>
        <h1>Admin</h1>
        <p className="lead">This page only reads. Nothing here changes the record, the review queue or a reader’s account.</p>
      </header>

      <section aria-labelledby="record">
        <h2 id="record">The record today</h2>
        <div className={styles.figures}>
          {chambers.map((c) => (
            <div key={c.body} className={styles.figure}><strong>{c.name}</strong><span>{statusLine(c)}</span></div>
          ))}
          <div className={styles.figure}><strong>{waiting.toLocaleString("en-US")}</strong><span>{waiting === 1 ? "item waits" : "items wait"} in the review queue</span></div>
          <div className={styles.figure}><strong>{gigabytes(bytes)}</strong><span>the store’s size</span></div>
          <div className={styles.figure}>
            <strong className={failing ? styles.failed : undefined}>{failing}</strong>
            <span>{failing === 1 ? "source’s" : "sources’"} last request failed, of {sources.length} the downloader asks</span>
          </div>
        </div>
      </section>

      <section aria-labelledby="sources">
        <h2 id="sources">Each source’s last request</h2>
        <div className="table-wrap">
          <table className="record">
            <thead><tr><th>Source</th><th>Last asked</th><th>Result</th></tr></thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td className="mono">{WHEN.format(new Date(s.lastRequested))}</td>
                  <td className={s.failed ? styles.failed : styles.working}>{s.failed ? `Failed: ${s.error}` : "Working"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="infrastructure">
        <h2 id="infrastructure">Infrastructure</h2>
        <div className={styles.groups}>
          {groups.map((group) => (
            <div key={group} className={styles.group}>
              <span className="eyebrow">{group}</span>
              <ul>
                {links.filter((l) => l.group === group).map((l) => (
                  <li key={l.url}><a href={l.url} rel="noreferrer">{l.name} ↗</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="passkey" className={styles.passkey}>
        <h2 id="passkey">Your sign-in</h2>
        <p className="small">
          {passkeys.length
            ? `This account has ${passkeys.length} passkey${passkeys.length === 1 ? "" : "s"} for the admin.`
            : "This account has no passkey for the admin yet. Add one, and sign in with it from now on."}
        </p>
        <AddPasskey />
      </section>
    </div>
  );
}
