import { shows } from "../lib/db/record.ts";
import { footerColumns, SITE_LINE } from "../lib/nav.ts";

/** The site's footer: every section, by column, the shows read from the lineup. */
export async function Footer() {
  const lineup = await shows();
  return (
    <footer className="site-footer">
      <div className="wrap footer-columns">
        <div className="footer-brand">
          <a href="/" className="brand" aria-label="Shining Beacon Media home">
            <span className="wordmark">Shining Beacon</span>
            <span className="motto">MEDIA</span>
          </a>
          <p className="small">{SITE_LINE} Votes are always blue and orange, never party colors.</p>
        </div>
        {footerColumns(lineup).map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <span className="eyebrow blue">{c.title}</span>
            {c.links.map((l) => <a key={l.label} href={l.href}>{l.label}</a>)}
          </nav>
        ))}
      </div>
      <div className="footer-motto">
        <span className="motto-large">E PLURIBUS UNUM</span>
        <span className="eyebrow">Out of many, one</span>
      </div>
      <div className="wrap footer-legal small">
        <span>© 2026 Shining Beacon Media · shiningbeaconmedia.com</span>
        <span><a href="/sources">Every number links to its source</a>. Corrections are posted and aired.</span>
      </div>
    </footer>
  );
}
