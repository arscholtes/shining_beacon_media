"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { seatFinder } from "../lib/floor.ts";
import { PlayInView } from "./PlayInView.tsx";

export type MapSeat = {
  personId: string; name: string; party: string | null; place: string | null;
  /** the two-letter code of the seat's state, drawn inside the seat; null draws none */
  initials: string | null;
  /** the code and name of the seat's state, which "Find a member" searches whether or not the code is drawn */
  state: string | null; stateName: string | null;
  /** the colour the seat is drawn in, one of the legend's keys */
  key: string;
  /** their answer on the chamber's latest roll call, in the source's words; null where none is on record */
  answer: string | null;
  /** the seat's top-left corner, as a percentage of the map's width and height */
  left: number; top: number;
};
export type LegendItem = { key: string; label: string; count: number };
export type Readout = { kicker: string; big: string; small: string };

type Props = {
  title: string; seats: MapSeat[];
  /** a seat's width, as a percentage of the map's width */
  size: number;
  legendTitle: string; legend: LegendItem[]; idle: Readout; view: "map" | "list";
  /** what the small line of a hovered seat says: the member's party, or their answer on the latest roll call */
  detail: "party" | "answer";
};

/** The floor's seat map and its list view: a seat per member, a search that picks members out, and a dialog for one member. */
export function SeatMap({ title, seats, size, legendTitle, legend, idle, view, detail }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [find, setFind] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const found = seatFinder(seats, find);
  const small = (s: MapSeat) => (detail === "party" ? s.party ?? "No party on record" : s.answer ?? "No answer on record");

  useEffect(() => {
    if (open === null) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  const shown = hover !== null ? seats[hover] : null;
  const readout: Readout = shown ? { kicker: `SEAT ${hover! + 1}${shown.place ? ` · ${shown.place}` : ""}`, big: shown.name, small: small(shown) } : idle;
  const member = open !== null ? seats[open] : null;
  // The latest vote sweeps in across the room by where each seat is: the record has no order for the answers.
  const fills = detail === "answer";
  const step = (by: number) => setOpen((i) => (i === null ? null : (i + by + seats.length) % seats.length));

  return (
    <div className="seatmap">
      <div className="map-controls" role="group" aria-label="Map controls">
        <div className="legend">
          <span className="eyebrow">{legendTitle}</span>
          {legend.map((l) => (
            <div key={l.key} className="legend-row"><span className={`dot k-${l.key}`} aria-hidden="true" /><span>{l.label}</span><span className="mono">{l.count}</span></div>
          ))}
        </div>
        <div className="find">
          <label htmlFor="msearch" className="eyebrow">Find a member</label>
          <input id="msearch" type="search" placeholder="Name or state" value={find} onChange={(e) => setFind(e.target.value)} />
        </div>
      </div>

      <div className="map-stage">
        <div className="map-head"><span>{title}</span><span className="mono small">{seats.length} SEATS · {view === "map" ? "CHOOSE A SEAT TO OPEN" : "CHOOSE A MEMBER TO OPEN"}</span></div>
        {view === "map" ? (
          <PlayInView><div className={fills ? "hemicycle fills" : "hemicycle"} onMouseLeave={() => setHover(null)}>
            {seats.map((s, i) => (
              <button key={s.personId} type="button" className={`seat k-${s.key}${found(s) ? "" : " dim"}`}
                style={{ left: `${s.left}%`, top: `${s.top}%`, width: `${size}%`, ...(fills && { "--x": s.left / 100 }) } as CSSProperties}
                aria-label={`${s.name}${s.place ? `, ${s.place}` : ""}, ${small(s)}. Open member.`}
                onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setOpen(i)}>
                {s.initials && <span className="initials" aria-hidden="true">{s.initials}</span>}
              </button>
            ))}
            <div className="readout" aria-live="polite">
              <span className="mono eyebrow">{readout.kicker}</span><span className="big">{readout.big}</span><span className="small">{readout.small}</span>
            </div>
          </div></PlayInView>
        ) : (
          <ul className="member-list">
            {seats.map((s, i) => found(s) && (
              <li key={s.personId}>
                <button type="button" onClick={() => setOpen(i)}>
                  <span className={`dot k-${s.key}`} aria-hidden="true" />
                  <span><span className="name">{s.name}</span><span className="small">{[s.place, small(s)].filter(Boolean).join(" · ")} · Seat {i + 1}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dialog ref={dialog} className="member-dialog" aria-labelledby="md-name" onClose={() => setOpen(null)}>
        {member && (
          <div className="dialog-body">
            <span className="eyebrow mono">SEAT {open! + 1}{member.place && ` · ${member.place}`}</span>
            <h2 id="md-name">{member.name}</h2>
            <p>{member.party ?? "No party on record"}</p>
            <p className="small">On the chamber’s latest roll call: {member.answer ?? "no answer on record"}</p>
            <div className="dialog-actions">
              <a className="button" href={`/members/${member.personId}`}>Open their page</a>
              <button type="button" onClick={() => step(-1)}>Previous seat</button>
              <button type="button" onClick={() => step(1)}>Next seat</button>
              <button type="button" onClick={() => setOpen(null)}>Close</button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
