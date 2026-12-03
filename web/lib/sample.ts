// Sample copy for parts of the front page that have no data yet. Headlines and dates are the Main artboard's;
// the body text is filler. Every piece is shown with a SAMPLE tag, and none of it names a member of any body.
// Delete an entry here when its real source is loaded.

const LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";

export const TOP_STORY = {
  kicker: "The lame duck",
  title: "Congress has until Dec. 11 to keep the government funded. Here is every way this ends.",
  dek: LOREM,
  href: "/floor",
};

export const DOCKET = [
  { month: "Dec", day: "11", text: "Government funding runs out. A stopgap or full-year bills must pass both chambers.", href: "/floor" },
  { month: "Dec", day: "31", text: "Medicare physician-payment and other extensions expire unless Congress acts.", href: "/calendar" },
  { month: "Jan", day: "3", text: "The 120th Congress convenes at noon. The first vote is for Speaker.", href: "/floor" },
  { month: "Jan", day: "25", text: "Indiana’s General Assembly reconvenes by this date. The budget session must end by Apr. 29.", href: "/statehouse" },
];

export const EXPLAINERS = [
  { kicker: "Article I", title: "The 120th Congress convenes Jan. 3 at noon. The first vote is for Speaker.", dek: LOREM, href: "/explainers" },
  { kicker: "Article II", title: "What an executive order can do, and what it can’t", dek: LOREM, href: "/explainers" },
  { kicker: "Article III", title: "How a case reaches the Supreme Court", dek: LOREM, href: "/explainers" },
];

export const WIKI_FEATURE = {
  title: "The Civil Rights Act of 1964",
  dek: LOREM,
  yea: 73,
  nay: 27,
  href: "/wiki/congress-88", // the Congress that passed it; the entry itself is not written yet
};
