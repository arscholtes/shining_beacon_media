// Sample copy for the Explainers page: a course, two diagrams, topics and a glossary, drafted until an editor writes and reviews them.
// Each points into the page of the site that shows the thing it explains. Shown with the SAMPLE tag.

export type Lesson = { title: string; dek: string; href: string };
export type GlossaryEntry = { term: string; text: string; href?: string };

export const LESSONS: Lesson[] = [
  { title: "Where a bill starts", dek: "A member introduces it, others sign on, and it gets a number.", href: "/floor#bills" },
  { title: "Committees, where most bills stop", dek: "Each chamber sends a bill to the committees that cover its subject.", href: "/floor#committees" },
  { title: "The floor and the roll call", dek: "How a chamber takes up a bill, and how every member’s answer is recorded.", href: "/floor" },
  { title: "The Senate’s sixty", dek: "Why ending debate takes more votes than passing a bill.", href: "/floor?chamber=us-senate" },
  { title: "Two chambers, one text", dek: "Both must pass the same words before a bill can go to the President.", href: "/floor#bills" },
  { title: "The President’s desk", dek: "Sign it, veto it, or let ten days pass.", href: "/white-house#vetoes" },
  { title: "When a law is challenged", dek: "How a case climbs from a district court to the Supreme Court.", href: "/courts" },
  { title: "Back home: the statehouse", dek: "The same steps, in fifty legislatures that pass far more bills.", href: "/statehouse" },
];

/** A diagram that plays a step at a time; `id` names its drawing. */
export type Diagram = { id: "bill" | "override"; title: string; steps: { title: string; text: string }[] };

/** Both rest on Article I, Section 7 of the Constitution. */
export const DIAGRAMS: Diagram[] = [
  { id: "bill", title: "How a bill becomes law", steps: [
    { title: "The House passes it", text: "A bill can start in either chamber, except one that raises revenue, which has to start in the House. This one starts in the House." },
    { title: "The Senate passes it", text: "Both chambers have to agree to the same words. If the Senate changes them, the House has to agree to the change." },
    { title: "It goes to the President", text: "The President has ten days, Sundays excepted, to act on it." },
    { title: "Three ways it can end", text: "Signed, it is law. Left unsigned for ten days, it is law too, unless Congress has adjourned by then. Returned with objections, it is vetoed." },
  ] },
  { id: "override", title: "Overriding a veto", steps: [
    { title: "The President returns the bill", text: "It goes back to the chamber where it started, with the President’s objections. Here, that is the House." },
    { title: "The House votes again", text: "Two-thirds have to agree: 290 of 435 when every seat is filled and every member votes." },
    { title: "Then the Senate votes", text: "Two-thirds again: 67 of 100 when every senator votes. Each vote is by name, and the names go in the chamber’s Journal." },
    { title: "It is law without the President", text: "When both chambers reach two-thirds, the bill is law. If either falls short, the veto stands." },
  ] },
];

export const TOPICS: Lesson[] = [
  { title: "Reading a roll call", dek: "Yea, nay, present, not voting, and what a pair means.", href: "/floor" },
  { title: "The record back to 1789", dek: "Every Congress and every roll call we hold.", href: "/wiki" },
  { title: "Who represents you", dek: "From the statehouse to Congress, found from your address.", href: "/my-reps" },
  { title: "Following the money", dek: "Fundraising, outside spending and the election calendar.", href: "/money" },
];

export const GLOSSARY: GlossaryEntry[] = [
  { term: "Cloture", text: "The Senate’s vote to end debate on a question, which usually takes three-fifths of senators.", href: "/floor?chamber=us-senate" },
  { term: "Committee", text: "A group of members that takes up bills in one subject before the full chamber does.", href: "/floor#committees" },
  { term: "Cosponsor", text: "A member who signs on to a bill after its sponsor introduces it." },
  { term: "Filibuster", text: "Extended debate in the Senate used to delay or block a vote." },
  { term: "Pocket veto", text: "A bill that dies unsigned because Congress adjourned within the President’s ten days.", href: "/white-house#vetoes" },
  { term: "Quorum", text: "The number of members who must be present for a chamber to do business: a majority." },
  { term: "Roll call", text: "A recorded vote in which each member’s answer is listed by name.", href: "/floor" },
  { term: "Sponsor", text: "The member who introduces a bill." },
  { term: "Veto", text: "The President’s refusal to sign a bill, which Congress can override by two-thirds of each chamber.", href: "/white-house#vetoes" },
];
