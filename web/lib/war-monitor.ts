// The War Monitor's fixed facts: the White House's calendar-year 2025 report under 50 U.S.C. 1549, the War Powers
// Resolution's deadlines, and Congress's record on the war power, each with the source it comes from. The votes come
// from the record through the war-powers topic (lib/db/war-monitor.ts).

/** The topic whose bills' roll calls the War Monitor lists. */
export const WAR_POWERS_TOPIC = "war-powers";

/** The report the eight places come from. Page numbers count the PDF's three pages. */
export const REPORT = {
  title: "Report on the Legal and Policy Frameworks for the United States’ Use of Military Force and Related National Security Operations, calendar year 2025",
  publisher: "The White House",
  url: "https://www.whitehouse.gov/wp-content/uploads/2026/02/Use-of-Military-Force-and-Related-National-Security-Operations.pdf",
  /** the PDF's own creation date; the report prints none */
  created: "Feb. 27, 2026",
  read: "Dec. 25, 2026",
  opening: "Pursuant to the President’s Article II authority, the U.S. Armed Forces assisted in the defense of Israel and used force in the following countries and regions: Iran, Iraq, Nigeria, Somalia, Syria, Yemen, the Caribbean Sea, and the Eastern Pacific Ocean.",
  openingPage: 1,
};

export type Authority = "article-ii" | "aumf-2001" | "no-change";

export const AUTHORITIES: Record<Authority, { label: string; note: string }> = {
  "article-ii": { label: "Article II", note: "The President’s own powers under the Constitution, with no act of Congress behind them." },
  "aumf-2001": { label: "2001 AUMF", note: "The authorization Congress passed on Sept. 14, 2001. The report cites it for operations in 2025." },
  "no-change": { label: "No change", note: "The report gives no new basis. It says only that nothing changed." },
};

export type Place = {
  id: string; code: string; name: string; authority: Authority;
  /** the report's own words for this place, and the page they are on */
  quote: string; page: number;
  /** where the place's dot sits on the globe; a drawing position, never printed */
  globe: { lat: number; lon: number };
  /** a sea area rather than a country, drawn with a ring around its dot */
  zone: boolean;
};

const CARIBBEAN_QUOTE = "President Trump ordered these strikes pursuant to his constitutional authority as Commander in Chief and Chief Executive and to conduct foreign relations. The strikes have been conducted consistent with the United States’ inherent right of self-defense.";

/** The eight places, in the order the report's opening sentence names them, each with the authority its own section cites. */
export const PLACES: Place[] = [
  { id: "iran", code: "HS-01", name: "Iran", authority: "article-ii", page: 2, globe: { lat: 32.4, lon: 53.7 }, zone: false,
    quote: "The United States took these necessary and proportionate actions to defend Israel and to protect its own security, citizens, and interests, consistent with Article 51 of the U.N. Charter. The President directed this action pursuant to his constitutional authority as Commander in Chief and Chief Executive and pursuant to his constitutional authority to conduct foreign relations." },
  { id: "iraq", code: "HS-02", name: "Iraq", authority: "aumf-2001", page: 1, globe: { lat: 33.2, lon: 43.7 }, zone: false,
    quote: "U.S. Forces continued operating in Iraq and Syria against ISIS and al-Qa’ida pursuant to the 2001 AUMF." },
  { id: "nigeria", code: "HS-03", name: "Nigeria", authority: "aumf-2001", page: 2, globe: { lat: 9.1, lon: 8.7 }, zone: false,
    quote: "Pursuant to the 2001 AUMF, on December 25, 2025, the United States conducted strikes targeting two ISIS locations in Sarma Valley, Sokoto State, Nigeria. The Government of Nigeria consented to this operation." },
  { id: "somalia", code: "HS-04", name: "Somalia", authority: "no-change", page: 2, globe: { lat: 5.2, lon: 46.2 }, zone: false,
    quote: "No change." },
  { id: "syria", code: "HS-05", name: "Syria", authority: "aumf-2001", page: 1, globe: { lat: 34.8, lon: 38.9 }, zone: false,
    quote: "U.S. Forces continued operating in Iraq and Syria against ISIS and al-Qa’ida pursuant to the 2001 AUMF." },
  { id: "yemen", code: "HS-06", name: "Yemen", authority: "article-ii", page: 2, globe: { lat: 15.5, lon: 48.5 }, zone: false,
    quote: "President Trump directed these actions consistent with his responsibility to protect lawfully deployed U.S. Forces and in furtherance of the United States’ national security and foreign policy interests, pursuant to his constitutional authority as Commander in Chief and Chief Executive and to conduct foreign relations." },
  { id: "caribbean-sea", code: "HS-07", name: "the Caribbean Sea", authority: "article-ii", page: 3, globe: { lat: 15.0, lon: -75.0 }, zone: true,
    quote: CARIBBEAN_QUOTE },
  { id: "eastern-pacific", code: "HS-08", name: "the Eastern Pacific Ocean", authority: "article-ii", page: 3, globe: { lat: 8.0, lon: -96.0 }, zone: true,
    quote: CARIBBEAN_QUOTE },
];

/** @return [[Authority, number][]] how many of the eight places rest on each authority, in AUTHORITIES' order */
export function byAuthority(): [Authority, number][] {
  return (Object.keys(AUTHORITIES) as Authority[]).map((a) => [a, PLACES.filter((p) => p.authority === a).length]);
}

/**
 * @param rot [number] the globe's turn now, in degrees
 * @param lon [number] the longitude to bring to the front
 * @return [number] the turn that faces it, reached the shorter way round
 */
export function turnTo(rot: number, lon: number): number {
  const shorter = ((((-lon - rot) % 360) + 540) % 360) - 180;
  return rot + shorter;
}

export type Source = { publisher: string; title: string; url: string; read: string };

const SENATE_WARS: Source = { publisher: "U.S. Senate", title: "Declarations of war by Congress", url: "https://www.senate.gov/about/powers-procedures/declarations-of-war.htm", read: "Dec. 25, 2026" };
const HOUSE_WPR: Source = { publisher: "House historian", title: "The War Powers Resolution", url: "https://history.house.gov/Historical-Highlights/1951-2000/The-War-Powers-Resolution/", read: "Dec. 25, 2026" };
const AUMF_LAW: Source = { publisher: "GovInfo", title: "Public Law 107-40, the Authorization for Use of Military Force", url: "https://www.govinfo.gov/content/pkg/PLAW-107publ40/html/PLAW-107publ40.htm", read: "Dec. 25, 2026" };
const SEC_1543: Source = { publisher: "U.S. Code", title: "50 U.S.C. 1543, reporting to Congress", url: "https://www.law.cornell.edu/uscode/text/50/1543", read: "Dec. 25, 2026" };
const SEC_1544: Source = { publisher: "U.S. Code", title: "50 U.S.C. 1544, the 60-day limit and removal by concurrent resolution", url: "https://www.law.cornell.edu/uscode/text/50/1544", read: "Dec. 25, 2026" };
const YOUNG: Source = { publisher: "Sen. Todd Young", title: "The 1991 and 2002 repeals in the final 2026 defense authorization act", url: "https://www.young.senate.gov/?p=13260", read: "Dec. 25, 2026" };
const ROLL_CALL: Source = { publisher: "Roll Call", title: "Congress inches toward reclaiming war powers with AUMF repeals (Dec. 24, 2025)", url: "https://rollcall.com/2025/12/24/congress-inches-toward-reclaiming-war-powers-with-aumf-repeals/", read: "Dec. 25, 2026" };

/** The War Powers Resolution's three deadlines, as the law states them. */
export const CLOCK: { span: string; what: string; cite: string; source: Source }[] = [
  { span: "48 hours", what: "for the President to report to Congress in writing, once forces are introduced into hostilities without a declaration of war", cite: "50 U.S.C. 1543(a)", source: SEC_1543 },
  { span: "60 days", what: "to end the use of force, unless Congress declares war, authorizes it, or extends the time by law", cite: "50 U.S.C. 1544(b)", source: SEC_1544 },
  { span: "30 more days", what: "only if the President certifies in writing that they are needed to bring the forces out safely", cite: "50 U.S.C. 1544(b)", source: SEC_1544 },
];

export type Milestone = { kicker: string; figure: string; title: string; line: string; votes?: { id: string; label: string }[]; sources: Source[] };

/** Congress's record on the war power, each line dated as its source dates it. */
export const MILESTONES: Milestone[] = [
  { kicker: "Art. I, § 8", figure: "11", title: "Declarations of war",
    line: "Congress has declared war 11 times, in five wars. The last three, against Bulgaria, Hungary and Romania, are dated June 4, 1942 in the Senate’s list.",
    sources: [SENATE_WARS] },
  { kicker: "Over a veto", figure: "1973", title: "The War Powers Resolution",
    line: "President Nixon vetoed it on Oct. 24, 1973, and Congress overrode the veto in November 1973. It set the 48-hour report and the 60-day limit.",
    sources: [HOUSE_WPR] },
  { kicker: "Pub. L. 107-40", figure: "2001", title: "The AUMF, still cited",
    line: "Passed on Sept. 14, 2001 and approved on Sept. 18, 2001. In the 2025 report, three of the eight places rest on it.",
    sources: [AUMF_LAW, { publisher: REPORT.publisher, title: "The calendar-year 2025 report", url: REPORT.url, read: REPORT.read }] },
  { kicker: "Dec. 2025", figure: "2", title: "Two authorizations repealed",
    line: "The 2026 defense authorization act, signed into law on Dec. 18, 2025, repealed the 1991 and the 2002 authorizations against Iraq. Roll Call: “It’s the first time Congress has clawed back a war authorization since the 1971 repeal of the Gulf of Tonkin resolution.”",
    votes: [{ id: "us-119-1-h-320", label: "House, Dec. 10, 2025" }, { id: "us-119-1-s-648", label: "Senate, Dec. 17, 2025" }],
    sources: [{ publisher: REPORT.publisher, title: "The 2002 repeal, section 8370", url: REPORT.url, read: REPORT.read }, YOUNG, ROLL_CALL] },
];

/** The law on removal that the war-powers resolutions use. */
export const REMOVAL = {
  quote: "shall be removed by the President if the Congress so directs by concurrent resolution",
  cite: "50 U.S.C. 1544(c)",
  source: SEC_1544,
};

/** Every outside source the page rests on, once each. */
export const SOURCES: Source[] = [
  { publisher: REPORT.publisher, title: REPORT.title, url: REPORT.url, read: REPORT.read },
  SEC_1543, SEC_1544, SENATE_WARS, HOUSE_WPR, AUMF_LAW, YOUNG, ROLL_CALL,
];
