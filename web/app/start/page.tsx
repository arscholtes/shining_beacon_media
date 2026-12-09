import { redirect } from "next/navigation";
import { AddPasskey } from "../../components/AddPasskey.tsx";
import { SelectAll } from "../../components/SelectAll.tsx";
import { ALERT_KINDS } from "../../lib/alerts.ts";
import { passkeysOf } from "../../lib/db/passkeys.ts";
import { alertsOf, followsOf, locationOf } from "../../lib/db/reader.ts";
import { peopleFor, shows, type Legislator } from "../../lib/db/record.ts";
import { requireViewer } from "../../lib/viewer.ts";
import { saveAddress, saveAlerts, savePeople, saveShows } from "./actions.ts";
import { easternToday } from "../../lib/dates.ts";

const STEPS = ["Address", "Your people", "Alerts", "Shows"];
const SEATS = [
  { marker: "/cd:", label: "U.S. House district" },
  { marker: "/sldu:", label: "state senate district" },
  { marker: "/sldl:", label: "state house district" },
];
const PROBLEMS: Record<string, string> = {
  unmatched: "The Census Bureau could not match that to one street address. Check the spelling, and include the city, state and ZIP code.",
  unreachable: "The Census Bureau's address service did not answer. Nothing was saved. Try again in a minute.",
};

const swornIn = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function seat(person: Legislator): string {
  const where = person.district ? ` · District ${person.district}` : "";
  return person.seated ? `${person.office}${where}` : `${person.office}-elect${where} · sworn in ${swornIn(person.startDate!)}`;
}

export default async function Start({ searchParams }: { searchParams: Promise<{ step?: string; problem?: string }> }) {
  const { userId } = await requireViewer();
  const { step: asked, problem } = await searchParams;
  const location = await locationOf(userId);
  const step = location.length ? Math.min(Math.max(Number(asked) || 1, 1), 4) : 1;
  if (String(step) !== asked) redirect(`/start?step=${step}`);

  const hasPasskey = (await passkeysOf(userId)).length > 0;

  return (
    <>
      {!hasPasskey && (
        <div className="notice">
          <p><strong>Next time, use your fingerprint.</strong> Add a passkey and this device's fingerprint, face or PIN signs you in. It never leaves the device.</p>
          <AddPasskey />
        </div>
      )}
      <span className="eyebrow">Get started · {step} of 4 · {STEPS[step - 1]}</span>
      {step === 1 && (
        <>
          <h1>Where do you live?</h1>
          <p>Your address finds the districts you are in. It is sent once to the U.S. Census Bureau to look them up, and we keep only the districts, never the address.</p>
          {problem && PROBLEMS[problem] && <div className="notice error"><p>{PROBLEMS[problem]}</p></div>}
          <form action={saveAddress}>
            <label className="field" htmlFor="address">Street address, city, state and ZIP code</label>
            <input id="address" name="address" type="text" required autoComplete="street-address" />
            <p className="small">A ZIP code alone is not enough: one ZIP code can sit in two districts, and we would rather ask than show you the wrong representative.</p>
            <button className="primary" type="submit">Continue</button>
          </form>
        </>
      )}
      {step === 2 && <People userId={userId} location={location} />}
      {step === 3 && <Alerts userId={userId} />}
      {step === 4 && <Shows userId={userId} />}
      <p className="small">You can change every one of these later.</p>
    </>
  );
}

async function People({ userId, location }: { userId: string; location: string[] }) {
  const people = await peopleFor(location, easternToday());
  const followed = await followsOf(userId, "person");
  // Their own representatives start ticked, as the design shows; once any are saved, the saved choice is shown.
  const isTicked = (id: string) => followed.length === 0 || followed.includes(id);
  const missing = SEATS.filter(({ marker }) => {
    const division = location.find((d) => d.includes(marker));
    return division && !people.some((p) => p.division === division);
  });
  return (
    <>
      <h1>These are yours</h1>
      <p>We follow them for you. Untick anyone you would rather not hear about.</p>
      <form action={savePeople}>
        <ul className="choices">
          {people.map((person) => (
            <li key={`${person.id}-${person.startDate}`}>
              <label>
                <input type="checkbox" name="person" value={person.id} defaultChecked={isTicked(person.id)} />
                <span>
                  <span className="name">{person.name}</span>
                  <span className="detail">{seat(person)}{person.party ? ` · ${person.party}` : ""}</span>
                </span>
              </label>
            </li>
          ))}
          {people.length > 1 && <li className="select-all"><SelectAll name="person" /></li>}
          {missing.map(({ label }) => (
            <li className="absent" key={label}>We have no one on file for your {label}. That is a gap in our records, not a vacant seat.</li>
          ))}
          <li className="absent">County and city officials are not covered yet.</li>
        </ul>
        <Nav back={1} />
      </form>
    </>
  );
}

async function Alerts({ userId }: { userId: string }) {
  const wanted = await alertsOf(userId);
  return (
    <>
      <h1>What should we tell you?</h1>
      <p>Pick what is worth an interruption. Nothing is ticked for you.</p>
      <form action={saveAlerts}>
        <ul className="choices">
          {ALERT_KINDS.map((kind) => (
            <li key={kind.id}>
              <label>
                <input type="checkbox" name="alert" value={kind.id} defaultChecked={wanted.includes(kind.id)} />
                <span>
                  <span className="name">{kind.label}</span>
                  {kind.detail && <span className="detail">{kind.detail}</span>}
                </span>
              </label>
            </li>
          ))}
          <li className="select-all"><SelectAll name="alert" /></li>
        </ul>
        <p className="small">Alerts will come by email. We are not sending any yet; your choices are saved for when we do. Text messages are not available yet, so we do not ask for a phone number.</p>
        <Nav back={2} />
      </form>
    </>
  );
}

async function Shows({ userId }: { userId: string }) {
  const [all, followed] = [await shows(), await followsOf(userId, "show")];
  return (
    <>
      <h1>Pick your shows</h1>
      <p>Follow a show and we will tell you when it goes live.</p>
      <form action={saveShows}>
        <ul className="choices">
          {all.map((show) => (
            <li key={show.id}>
              <label>
                <input type="checkbox" name="show" value={show.id} defaultChecked={followed.includes(show.id)} />
                <span>
                  <span className="name">{show.name}</span>
                  <span className="detail">{show.covers}</span>
                </span>
              </label>
            </li>
          ))}
          <li className="select-all"><SelectAll name="show" /></li>
        </ul>
        <Nav back={3} last />
      </form>
    </>
  );
}

function Nav({ back, last = false }: { back: number; last?: boolean }) {
  return (
    <div className="row">
      <a className="button" href={`/start?step=${back}`}>Back</a>
      <button className="primary" type="submit">{last ? "Finish and see my page" : "Continue"}</button>
    </div>
  );
}
