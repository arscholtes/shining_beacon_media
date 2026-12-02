// A person's portrait, linked from where its source serves it and never copied, and the credit line its licence asks for.
import type { Portrait } from "../lib/db/member.ts";

const SOURCE: Record<string, string> = { "unitedstates-images": "official photo via unitedstates/images", "wikimedia-commons": "Wikimedia Commons" };

/** The portrait, filling the ring its caller draws. No referrer, so the host does not learn which page the reader is on. */
export function PortraitImage({ portrait, name }: { portrait: Portrait; name: string }) {
  return <img className="portrait" src={portrait.url} alt={`Portrait of ${name}`} referrerPolicy="no-referrer" loading="lazy" />;
}

/** The credit line: the author, the licence (linked when the source gives a web address for it) and where it comes from. */
export function PortraitCredit({ portrait }: { portrait: Portrait }) {
  return (
    <p className="small credit">
      Portrait: {portrait.author && <>{portrait.author} · </>}
      {portrait.licenseUrl ? <a href={portrait.licenseUrl}>{portrait.license}</a> : portrait.license}
      {" · "}<a href={portrait.pageUrl}>{SOURCE[portrait.sourceId] ?? portrait.sourceId}</a>
    </p>
  );
}
