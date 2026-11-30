import { Sources } from "../../components/Sources.tsx";
import { locationOf } from "../../lib/db/reader.ts";
import { peopleFor } from "../../lib/db/record.ts";
import { viewer } from "../../lib/viewer.ts";
import styles from "../search/tools.module.css";
import { Delegation, RepFinder } from "./RepFinder.tsx";
import { easternToday } from "../../lib/dates.ts";

/** Your representatives, built to the MyReps design board: everyone who holds a seat for the reader's districts, from
 * the districts kept on their account, or from an address used once and not kept. */
export default async function MyRepsPage() {
  const reader = await viewer();
  const divisions = reader ? await locationOf(reader.userId) : [];
  const people = divisions.length ? await peopleFor(divisions, easternToday()) : null;
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Your representatives</span>
        <h1>Everyone who votes on your behalf</h1>
        <p className="lead">Your members of Congress and your state legislators. City and county officials are not loaded yet.</p>
      </header>
      {people ? (
        <>
          <Delegation people={people} />
          <p className="small">From the districts on your account. <a href="/settings">Change your address</a></p>
        </>
      ) : <RepFinder />}
      <Sources ids={["congress-legislators", "openstates"]} />
    </div>
  );
}
