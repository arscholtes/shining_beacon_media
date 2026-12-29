import type { CSSProperties } from "react";
import { type Line, panels, type Strip } from "../lib/backstage.ts";
import { CREW, tag } from "../lib/crew.ts";
import { cameraAt, LAYERS, layerHref, SPAN, STUDIOS } from "../lib/studios.ts";
import styles from "./BackstageStrip.module.css";
import { CrewFigure, Lamp, Portrait, Rig } from "./StudioCrew.tsx";

export const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
const BECS = { name: "Becs", job: "Host" };

/** @return the cast member an id names; throws for one the roster does not hold */
function member(id: string) {
  const person = CREW.find((p) => p.id === id);
  if (!person) throw new Error(`No one on the crew has the id "${id}": add them to lib/crew.json`);
  return person;
}

/** One person in a panel: in the room, or on a screen for someone who works in New York and is not there now. */
function Figure({ who, showId }: { who: string; showId: string }) {
  if (who === "becs") return <span className={`${styles.figure} ${styles.lamp}`}><Lamp /><span className={styles.tag}>{tag(BECS)}</span></span>;
  const person = member(who);
  const away = person.figure === "desk" && person.studio !== showId;
  return (
    <span className={`${styles.figure} ${away ? styles.call : ""}`} data-on-call={away ? who : undefined}>
      {away ? <span className={styles.screen}><Portrait look={person.look} /></span>
        : person.figure === "desk" ? <span className={styles.desk} data-desk={who}><Rig /><CrewFigure person={person} /></span> : <CrewFigure person={person} />}
      <span className={styles.tag}>{tag(person)}</span>
    </span>
  );
}

function Panel({ lines, showId, camera }: { lines: Line[]; showId: string; camera: number }) {
  const people = [...new Set(lines.map((l) => l.who))];
  return (
    <li className={styles.panel}>
      <div className={styles.scene} aria-hidden="true">
        <svg className={styles.room} viewBox="0 0 1100 900" preserveAspectRatio="xMidYMax slice">
          {cameraAt(camera).map((x, i) => <image key={i} href={layerHref(showId, i)} x={x} y={0} width={LAYERS[i]!.width} height={900} />)}
        </svg>
        <div className={styles.people}>{people.map((who) => <Figure key={who} who={who} showId={showId} />)}</div>
      </div>
      <div className={styles.words}>
        {lines.map((l, i) => l.does ? <p key={i} className={styles.action}>{l.does}</p>
          : <p key={i} className={styles.bubble} data-side={people.indexOf(l.who) === 0 ? "left" : "right"}><b>{speaker(l.who)}</b> {l.says}</p>)}
      </div>
    </li>
  );
}

/** A fact a strip takes from the record, linked to the page of the site it is on or the official one off it. */
export function Fact({ fact }: { fact: Strip["facts"][number] }) {
  return fact.from.startsWith("/") ? <a href={fact.from}>{fact.says}</a> : <a href={fact.from} rel="noreferrer">{`${fact.says} ↗`}</a>;
}

/** @return [string] the first name of whoever says a line */
export function speaker(who: string): string {
  return who === "becs" ? BECS.name : member(who).name;
}

/** One day's strip: a panel for each turn in the talk, in the studio it is set in, and what it takes from the record. */
export function StripView({ strip }: { strip: Strip }) {
  const studio = STUDIOS[strip.showId]!, drawn = panels(strip.lines);
  return (
    <article aria-labelledby={`strip-${strip.date}`} className={styles.strip} style={{ "--acc": studio.accent } as CSSProperties}>
      <header>
        <h2 id={`strip-${strip.date}`}><time dateTime={strip.date}>{DAY.format(new Date(strip.date))}</time></h2>
        <p className="mono small">{[`Studio ${studio.num}`, studio.room, strip.clock].filter(Boolean).join(" · ")}</p>
        <p>{strip.today}</p>
      </header>
      <ol className={styles.panels}>
        {drawn.map((lines, i) => <Panel key={i} lines={lines} showId={strip.showId} camera={drawn.length === 1 ? SPAN / 2 : Math.round((i * SPAN) / (drawn.length - 1))} />)}
      </ol>
      {strip.facts.length > 0 && <p className="small source-line">From the record: {strip.facts.map((f, i) => <span key={i}>{i > 0 && " "}<Fact fact={f} /></span>)}</p>}
    </article>
  );
}

/** Everyone in the studios, by name and job, with what the story has told of them so far. */
export function BackstageCast() {
  return (
    <ul className={styles.cast}>
      {CREW.map((p) => (
        <li key={p.id}>
          <span className={styles.face} aria-hidden="true"><Portrait look={p.look} /></span>
          <span><strong>{p.full}</strong><span className="mono small">{p.job}</span>{p.about && <span>{p.about}</span>}</span>
        </li>
      ))}
      <li>
        <span className={`${styles.face} ${styles.small}`} aria-hidden="true"><Lamp /></span>
        <span><strong>Becs</strong><span className="mono small">Host</span><span>The crew’s favourite coworker. Speaks rarely, warm and a little wry.</span></span>
      </li>
    </ul>
  );
}
