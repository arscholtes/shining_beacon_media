import { signOut } from "../app/you/actions.ts";
import { viewer } from "../lib/viewer.ts";

/** The header on the admin's address: the wordmark, that this is the staff side, and a way out. */
export async function StaffBar() {
  const staff = await viewer();
  return (
    <header className="site-header">
      <div className="wrap brand-row">
        <a href="/admin" className="brand" aria-label="Shining Beacon Media admin">
          <span className="wordmark">Shining Beacon</span>
          <span className="motto">MEDIA · STAFF</span>
        </a>
        {staff && (
          <form action={signOut} className="account">
            <span className="small">{staff.email}</span>
            <button type="submit">Sign out</button>
          </form>
        )}
      </div>
    </header>
  );
}
