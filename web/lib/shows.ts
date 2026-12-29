// How the lineup is named wherever it is listed, and each show page's own words, colours and display face, from the
// show boards of Dec. 25. The lineup itself (name, what it covers, order) and each rundown are in the database. No time
// slot is shown until the schedule is set, so the boards' days and hours are left out.
import type { NavLink } from "./nav.ts";

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

/** @return [string] the lineup's heading for `count` shows, the number in words: "Seven shows" */
export function lineupTitle(count: number): string {
  return `${WORDS[count] ?? count} ${count === 1 ? "show" : "shows"}`;
}

/** The channel every show is on. */
export const CHANNEL = "https://www.youtube.com/@shiningbeaconmedia";

export type ShowFace = "caslon" | "barlow" | "pinyon" | "cinzel" | "besley" | "marcellus" | "old-standard";

export type ShowPageCopy = {
  kicker: string;
  /** the wordmark, part by part, each in its face */
  wordmark: { text: string; face: ShowFace }[];
  tagline: string;
  about: string;
  /** the founding text the show stands on, as the National Archives transcribes it */
  founding: { cite: string; text: string };
  /** the segment the show is known for; `id` is its section's anchor */
  signature: { id: string; name: string; line: string; link: NavLink };
  deeper: NavLink[];
  /** the show's colour, and the deep ground its hero sits on */
  accent: string; ground: string;
  /** the show's playlist on the channel, which its YouTube links open; a show without one links the channel */
  playlist?: string;
};

export const SHOW_PAGES: Record<string, ShowPageCopy> = {
  "yea-or-nay": {
    kicker: "Art. I · Bills in Congress",
    wordmark: [{ text: "Yea", face: "caslon" }, { text: "or", face: "caslon" }, { text: "Nay", face: "caslon" }],
    tagline: "One bill. Both sides. Your call.",
    about: "The flagship. Each episode takes one bill that is headed for a vote, reads what it actually says, and puts the strongest case for and against it on the record before asking the only question the Clerk asks: yea or nay.",
    founding: { cite: "Article I, Section 5", text: "…the Yeas and Nays of the Members of either House on any question shall, at the Desire of one fifth of those Present, be entered on the Journal." },
    signature: { id: "your-call", name: "Your Call", line: "Every episode ends the way a floor debate does. You vote, then we show the result beside the real roll call.",
      link: { label: "Read a bill page", href: "/floor#bills" } },
    deeper: [{ label: "Read a bill page", href: "/floor#bills" }, { label: "Preview the next vote", href: "/floor#votes" }, { label: "Find a member on The Floor", href: "/floor" }],
    accent: "#3A56C8", ground: "#101B4A",
    playlist: "https://www.youtube.com/playlist?list=PLN4MhgQ1au6c",
  },
  "the-whip-count": {
    kicker: "Art. I · The vote, live",
    wordmark: [{ text: "The", face: "barlow" }, { text: "Whip Count", face: "barlow" }],
    tagline: "Vote night, seat by seat.",
    about: "A standing count of where the week’s biggest votes stand, and a live broadcast whenever a major vote is called: the threshold on screen, every position sourced, and what each member said next to how they voted.",
    founding: { cite: "Article I, Section 5", text: "…a Majority of each shall constitute a Quorum to do Business; but a smaller Number may adjourn from day to day, and may be authorized to compel the Attendance of absent Members…" },
    signature: { id: "the-count", name: "The Count", line: "The tally as it comes in, with the number it takes to pass always on screen.",
      link: { label: "Vote preview", href: "/floor#votes" } },
    deeper: [{ label: "Vote preview", href: "/floor#votes" }, { label: "The Floor seat map", href: "/floor" }, { label: "Capitol live feeds", href: "/capitol-live" }, { label: "Watch live", href: "/live" }],
    accent: "#56E0C2", ground: "#062226",
  },
  "faithfully-executed": {
    kicker: "Art. II · The executive",
    wordmark: [{ text: "Faithfully", face: "pinyon" }, { text: "Executed", face: "caslon" }],
    tagline: "What the executive branch did, in its own text.",
    about: "Orders, proclamations, rules and nominations, read from the documents themselves. What was signed, what the text directs, which agency has to act, and what Congress and the courts can do about it.",
    founding: { cite: "Article II, Section 3", text: "…he shall take Care that the Laws be faithfully executed, and shall Commission all the Officers of the United States." },
    signature: { id: "the-signing-desk", name: "The Signing Desk", line: "Each action gets a tracker, from the signature to the Federal Register to the courts.",
      link: { label: "See the executive actions", href: "/white-house#actions" } },
    deeper: [{ label: "The White House desk", href: "/white-house" }, { label: "An executive action, tracked", href: "/white-house#actions" }, { label: "The Cabinet", href: "/white-house/cabinet" }, { label: "Rules open for comment", href: "/rules" }],
    accent: "#E6EAF4", ground: "#1A2132",
  },
  "so-ordered": {
    kicker: "Art. III · The courts",
    wordmark: [{ text: "So Ordered", face: "cinzel" }],
    tagline: "What the Court decided, and what it means on Monday.",
    about: "The Supreme Court and the federal bench, from the question presented to the holding. Argument days, opinion days, the vote, and the passages that matter, read from the opinions themselves.",
    founding: { cite: "Article III, Section 2", text: "The judicial Power shall extend to all Cases, in Law and Equity, arising under this Constitution, the Laws of the United States, and Treaties made, or which shall be made, under their Authority…" },
    signature: { id: "the-bench", name: "The Bench", line: "Nine seats, in the order the Court actually sits: the Chief Justice at the center, then by seniority, alternating outward.",
      link: { label: "The justices", href: "/courts#justices" } },
    deeper: [{ label: "The Courts desk", href: "/courts" }, { label: "A case, start to finish", href: "/courts#cases" }, { label: "The justices", href: "/courts#justices" }, { label: "The federal judiciary", href: "/courts/federal" }],
    accent: "#E2B654", ground: "#1E170A",
  },
  "the-several-states": {
    kicker: "Amend. X · States and territories",
    wordmark: [{ text: "The Several", face: "besley" }, { text: "States", face: "besley" }],
    tagline: "Fifty states, five territories, one District. Closer to home.",
    about: "Most of the law you live under is written in a statehouse, a county building or a city hall. Each week: what the legislatures are doing, one policy being tried in one place, and the people in the territories and the District who live under federal law without a vote in Congress.",
    founding: { cite: "Amendment X", text: "The powers not delegated to the United States by the Constitution, nor prohibited by it to the States, are reserved to the States respectively, or to the people." },
    signature: { id: "the-map", name: "The Map", line: "Fifty states, the District and five territories, every one the same size.",
      link: { label: "Find your statehouse", href: "/statehouse" } },
    deeper: [{ label: "Statehouses", href: "/statehouse" }, { label: "Your representatives", href: "/my-reps" }, { label: "For you", href: "/" }, { label: "Explainers", href: "/explainers" }],
    accent: "#B49CFF", ground: "#1E173E",
  },
  "among-nations": {
    kicker: "Art. I, II & VI · Foreign affairs",
    wordmark: [{ text: "Among", face: "marcellus" }, { text: "Nations", face: "marcellus" }],
    tagline: "What the United States promised, and to whom.",
    playlist: "https://www.youtube.com/playlist?list=PLMp5a1yStxx4",
    about: "The Constitution splits foreign affairs on purpose. The President negotiates and commands. The Senate consents to treaties and ambassadors. Congress declares war, pays for it and regulates trade. Each week: what was signed, what was sent, where force was used, and which branch has the next move.",
    founding: { cite: "Article II, Section 2", text: "He shall have Power, by and with the Advice and Consent of the Senate, to make Treaties, provided two thirds of the Senators present concur; and he shall nominate, and by and with the Advice and Consent of the Senate, shall appoint Ambassadors…" },
    signature: { id: "war-monitor", name: "War Monitor", line: "Where the United States used force, and the legal authority the government itself cites for each place. Built from its own yearly report to Congress, not from our estimates.",
      link: { label: "Enter the station", href: "/world/war-monitor" } },
    deeper: [{ label: "The World desk", href: "/world" }, { label: "The War Monitor station", href: "/world/war-monitor" }, { label: "The White House desk", href: "/white-house" }, { label: "Explainers", href: "/explainers" }],
    accent: "#B7C96A", ground: "#222911",
  },
  "in-congress-assembled": {
    kicker: "The Congressional Wiki · History",
    wordmark: [{ text: "In Congress", face: "old-standard" }, { text: "Assembled", face: "old-standard" }],
    tagline: "The record, read back.",
    about: "One vote from the record each month: the document on the table, who was in the room, what they said, how the roll was called, and where it still shows up today. Built from the Congressional Wiki.",
    founding: { cite: "The Declaration of Independence", text: "We, therefore, the Representatives of the united States of America, in General Congress, Assembled…" },
    signature: { id: "the-division", name: "The Division", line: "The roll call, as it was recorded. From the record: the Civil Rights Act of 1964.",
      link: { label: "The Congressional Wiki", href: "/wiki" } },
    deeper: [{ label: "The Congressional Wiki", href: "/wiki" }, { label: "Explainers", href: "/explainers" }],
    accent: "#EADFC0", ground: "#37301D",
  },
};

/** The four roll calls on H.R. 7152 that In Congress Assembled's board shows, as the record's Voteview ids. */
export const DIVISION: { id: string; label: string }[] = [
  { id: "us-88-h-v128", label: "House passes H.R. 7152" },
  { id: "us-88-s-v302", label: "Senate invokes cloture" },
  { id: "us-88-s-v409", label: "Senate passes the bill, amended" },
  { id: "us-88-h-v182", label: "House agrees to the Senate version" },
];

/** What every show promises, as the show boards say it. */
export const HOUSE_RULES: { title: string; line: string }[] = [
  { title: "The source is on screen", line: "Bill text, roll calls, orders and opinions are shown as we read them, with a link under every episode." },
  { title: "Votes are never party colors", line: "Yea is blue and nay is orange on every show, so a vote reads as a vote and not as a team." },
  { title: "Corrections go on air", line: "If we get something wrong we fix the page, say so in the next episode, and log it publicly." },
];
