import { notFound } from "next/navigation";
import { Epigraph } from "../../../components/Epigraph.tsx";
import { Sources } from "../../../components/Sources.tsx";
import { officers } from "../../../lib/committee.ts";
import { committeeMembers, committeePage, type CommitteeMember } from "../../../lib/db/committee.ts";
import { committeeHome, committeeHref } from "../../../lib/routes.ts";

// The same for every reader: rendered once every ten minutes and served from the server's memory in between.
export const dynamic = "force-static";
export const revalidate = 600;

const SIDES = [["majority", "Majority"], ["minority", "Minority"], [null, "Members"]] as const;

/** A committee's page, built to the Committee design board with what the record holds: the committee as its source gives
 * it, its officers and roster, and its subcommittees. Bills, hearings and committee votes say that we hold none yet. */
export default async function CommitteePage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const committee = await committeePage(id);
  if (!committee) notFound();
  const members = await committeeMembers(id);
  const leads = officers(members);
  const sides = SIDES.map(([side, title]) => ({ title, members: members.filter((m) => m.side === side) })).filter((s) => s.members.length > 0);
  const counted = sides.filter((s) => s.title !== "Members");
  const home = committeeHome(committee.bodyId, committee.stateCode);

  return (
    <div className="wide bill committee">
      <nav aria-label="Breadcrumb" className="small crumbs">
        {home?.startsWith("/floor")
          ? <><a href="/floor">The Floor</a>{committee.chamber && <> / {committee.chamber}</>} / <a href={home}>Committees</a></>
          : home
            ? <><a href="/statehouse">Statehouses</a> / <a href={home}>{committee.chamber}</a> / Committees</>
            : <>Committees</>}
        {committee.parent && <> / <a href={committeeHref(committee.parent.id)}>{committee.parent.name}</a></>}
      </nav>
      <header className="bill-head">
        <div className="bill-id">
          {committee.parent && <span className="eyebrow blue">Subcommittee of {committee.parent.name}</span>}
          <h1>{committee.name}</h1>
          {committee.jurisdiction && <p className="service">{committee.jurisdiction}</p>}
          <p className="service small">
            {leads.map((o, i) => <span key={o.personId}>{i > 0 && " · "}{o.role}: <a href={`/members/${o.personId}`}><strong>{o.name}</strong></a></span>)}
            {leads.length > 0 && " · "}{members.length} member{members.length === 1 ? "" : "s"}
          </p>
        </div>
        {committee.url && <a className="button" href={committee.url} rel="noreferrer">Committee website ↗</a>}
      </header>

      {counted.length > 0 && (
        <section aria-label="Membership by side" className="sides">
          <div className="sidebar" role="img" aria-label={counted.map((s) => `${s.title} ${s.members.length}`).join(", ")}>
            {counted.map((s) => <div key={s.title} className={s.title === "Majority" ? "majority" : "minority"} style={{ flexGrow: s.members.length }} />)}
          </div>
          <span className="mono small">{counted.map((s) => `${s.title} ${s.members.length}`).join(" · ")}</span>
        </section>
      )}

      <div className="bill-body">
        <div className="bill-main">
          <section aria-labelledby="roster-h" className="member-section">
            <div className="section-head"><h2 id="roster-h">Who sits on it</h2></div>
            {sides.length === 0 && <p className="small">The source lists no members for this committee.</p>}
            <div className="answer-groups">
              {sides.map((s) => (
                <div key={s.title} className="answer-group">
                  <h3>{s.title} <span className="mono">{s.members.length}</span></h3>
                  <ul>{s.members.map((m) => <Seat key={m.personId} member={m} />)}</ul>
                </div>
              ))}
            </div>
            <p className="small source-line">Roles and order as the committee’s source lists them; party and seat are from each member’s latest term.</p>
          </section>

          <section aria-labelledby="bc-h" className="member-section">
            <div className="section-head"><h2 id="bc-h">Bills before the committee</h2></div>
            <p className="small">We don’t yet record which committee a bill was sent to, so none are listed here. That link is next on our list.</p>
          </section>

          <section aria-labelledby="cv-h" className="member-section">
            <div className="section-head"><h2 id="cv-h">Hearings and committee votes</h2></div>
            <p className="small">We hold no hearings or recorded committee votes yet.</p>
          </section>
        </div>

        <aside aria-label="Subcommittees" className="glance">
          <dl>
            <div>
              <dt>{committee.parent ? "Part of" : "Subcommittees"}</dt>
              {committee.parent
                ? <dd><a href={committeeHref(committee.parent.id)}>{committee.parent.name}</a></dd>
                : committee.subcommittees.length > 0
                  ? committee.subcommittees.map((s) => <dd key={s.id}><a href={committeeHref(s.id)}>{s.name}</a></dd>)
                  : <dd>None listed</dd>}
            </div>
            {committee.chamber && <div><dt>Chamber</dt><dd>{committee.chamber}</dd></div>}
          </dl>
        </aside>
      </div>

      <Epigraph cite="U.S. Constitution · Article I, Section 5" text="Each House may determine the Rules of its Proceedings…"
        gloss="Committees exist because each chamber wrote them into its rules." />
      <Sources ids={[committee.sourceId]} />
    </div>
  );
}

/** One member in the roster: their name linked to their page, their role where it is more than member, and their seat. */
function Seat({ member }: { member: CommitteeMember }) {
  const role = member.role && member.role.toLowerCase() !== "member" ? member.role : null;
  return (
    <li>
      <a href={`/members/${member.personId}`}>{member.name}</a>
      <span className="small"> {[role, member.party, member.place].filter(Boolean).join(" · ")}</span>
    </li>
  );
}
