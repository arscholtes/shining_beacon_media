// The World desk's fixed words: the canvas's World board, each line checked against the source beside it. Quotations of
// the Constitution are the National Archives transcription's. The votes and resolutions come from the record
// (lib/db/world.ts), and the War Monitor's places and clock from lib/war-monitor.ts.
import type { Source } from "./war-monitor.ts";

const READ = "Dec. 26, 2026";

const CONSTITUTION: Source = { publisher: "National Archives", title: "The Constitution of the United States: A Transcription", url: "https://www.archives.gov/founding-docs/constitution-transcript", read: READ };
const SENATE_TREATIES: Source = { publisher: "U.S. Senate", title: "About treaties", url: "https://www.senate.gov/about/powers-procedures/treaties.htm", read: READ };
const CASE_ZABLOCKI: Source = { publisher: "U.S. Code", title: "1 U.S.C. 112b, international agreements reported to Congress (the Case-Zablocki Act)", url: "https://www.law.cornell.edu/uscode/text/1/112b", read: READ };
const CRS_TRADE: Source = { publisher: "Congressional Research Service", title: "Congressional and Executive Authority Over Foreign Trade Agreements (R47679, updated Sept. 25, 2025)", url: "https://www.congress.gov/crs_external_products/R/HTML/R47679.html", read: READ };
const CHARGE: Source = { publisher: "National Museum of American Diplomacy", title: "Chargé d’affaires", url: "https://diplomacy.state.gov/encyclopedia/charge-daffaires/", read: READ };
const ARMS_REVIEW: Source = { publisher: "U.S. Code", title: "22 U.S.C. 2776, Congress’s review of arms sales and exports", url: "https://www.law.cornell.edu/uscode/text/22/2776", read: READ };

/** The desk's opening, in the board's words. Aid is left out of the list until the page shows it. */
export const OPENING = {
  kicker: "Article VI · The world desk",
  title: "The United States, among nations",
  dek: "Treaties, ambassadors, arms sales and the use of force. What each branch has done, read from the documents it filed.",
};

export type Power = { who: string; cite: string; line: string; quotes: string[] };

/** Who holds which power abroad, each with the Constitution's own words for it. */
export const POWERS: Power[] = [
  { who: "The President", cite: "Art. II, §§ 2–3", line: "Negotiates treaties, receives ambassadors and commands the armed forces.",
    quotes: ["The President shall be Commander in Chief of the Army and Navy of the United States", "he shall receive Ambassadors and other public Ministers"] },
  { who: "The Senate", cite: "Art. II, § 2", line: "Consents to a treaty by two thirds of the senators present. Confirms ambassadors by a majority.",
    quotes: ["to make Treaties, provided two thirds of the Senators present concur", "by and with the Advice and Consent of the Senate, shall appoint Ambassadors, other public Ministers and Consuls"] },
  { who: "The Congress", cite: "Art. I, § 8", line: "Declares war, raises and pays for the armed forces, and regulates commerce with foreign nations.",
    quotes: ["To declare War", "To regulate Commerce with foreign Nations"] },
];
export const POWERS_SOURCE = CONSTITUTION;

/** The board's "Two thirds of what?" box, with the Senate's own account of what its vote does. */
export const TWO_THIRDS = {
  question: "Two thirds of what?",
  answer: "Two thirds of the senators present, not of all one hundred.",
  line: "If every senator votes, that is 67. The Senate does not ratify treaties. It approves or rejects a resolution of ratification, and ratification takes place when the United States and the other country or countries exchange the instruments of ratification.",
  figure: "67",
  caption: "votes, with all 100 senators voting",
  source: SENATE_TREATIES,
};

export type Agreement = { approval: string; kind: string; line: string; source: Source; cite: string };

/** The three kinds of promise the United States makes abroad, by who has to approve each. */
export const PROMISES: Agreement[] = [
  { approval: "Two thirds of the Senate", kind: "A treaty",
    line: "The form the Constitution names. Once ratified it is the supreme law of the land, beside the Constitution and federal statutes.",
    source: CONSTITUTION, cite: "Art. VI" },
  { approval: "A majority of both chambers", kind: "A congressional-executive agreement",
    line: "Approved by an ordinary law. All of the country’s comprehensive free trade agreements, NAFTA and the USMCA among them, were made this way.",
    source: CRS_TRADE, cite: "CRS R47679" },
  { approval: "No vote at all", kind: "A sole executive agreement",
    line: "Made on the President’s authority alone. A 1972 law, the Case-Zablocki Act, requires the State Department to report the text to Congress.",
    source: CASE_ZABLOCKI, cite: "1 U.S.C. 112b" },
];

/** How an ambassador is chosen, and who runs the post until one is confirmed. */
export const AMBASSADORS = {
  line: "An ambassador is nominated by the President and confirmed by a majority of the Senate. Until then the post is run by a chargé d’affaires.",
  source: CHARGE,
  enBloc: "Nominations the Senate confirmed together, en bloc, are not listed: its record of those votes does not name the posts.",
};

/** Congress's review of an arms sale, as 22 U.S.C. 2776 sets it. */
export const ARMS = {
  title: "Thirty days to say no",
  line: "Congress gets 30 days to review most major sales, and 15 for NATO members and five other close allies. It can block one by enacting a joint resolution.",
  cite: "22 U.S.C. 2776(b)",
  source: ARMS_REVIEW,
};

/** The founding text the desk closes on. */
export const EPIGRAPH = {
  cite: "Article VI",
  text: "This Constitution, and the Laws of the United States which shall be made in Pursuance thereof; and all Treaties made, or which shall be made, under the Authority of the United States, shall be the supreme Law of the Land",
  gloss: "A treaty the Senate consents to stands beside the Constitution and the laws Congress passes.",
};

/** Every outside source the desk rests on, once each. The War Monitor's own sources are on its page. */
export const SOURCES: Source[] = [CONSTITUTION, SENATE_TREATIES, CRS_TRADE, CASE_ZABLOCKI, CHARGE, ARMS_REVIEW];
