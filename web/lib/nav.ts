// The links in the header, the footer and the front page's directory, as the Header, Footer and Main artboards list them.

import type { Show } from "./db/record.ts";

export type NavLink = { label: string; href: string };

export const HEADER_NAV: (NavLink & { kicker: string })[] = [
  { kicker: "Front page", label: "Home", href: "/" },
  { kicker: "Art. I", label: "The Floor", href: "/floor" },
  { kicker: "Art. II", label: "White House", href: "/white-house" },
  { kicker: "Art. III", label: "Courts", href: "/courts" },
  { kicker: "Amend. X", label: "Statehouses", href: "/statehouse" },
  { kicker: "Art. VI", label: "World", href: "/world" },
  { kicker: "On air", label: "Shows", href: "/shows" },
  { kicker: "The record", label: "Congressional Wiki", href: "/wiki" },
  { kicker: "Civics", label: "Explainers", href: "/explainers" },
];

export const HEADER_LINKS: NavLink[] = [
  { label: "Capitol live", href: "/capitol-live" },
  { label: "Calendar", href: "/calendar" },
  { label: "My reps", href: "/my-reps" },
  { label: "Search", href: "/search" },
];

/** @return [{ title: string; links: NavLink[] }[]] the footer's columns, its Shows column being the lineup given, in its order */
export const footerColumns = (lineup: Show[]): { title: string; links: NavLink[] }[] => [
  { title: "Congress", links: [
    { label: "The Floor", href: "/floor" }, { label: "Bills", href: "/floor#bills" }, { label: "Vote previews", href: "/floor#votes" },
    { label: "Committees", href: "/floor#committees" }, { label: "Calendar", href: "/calendar" }, { label: "Money and elections", href: "/money" },
  ] },
  { title: "The branches", links: [
    { label: "White House", href: "/white-house" }, { label: "The Cabinet", href: "/white-house/cabinet" }, { label: "Rules and comments", href: "/rules" },
    { label: "Courts", href: "/courts" }, { label: "Federal judiciary", href: "/courts/federal" }, { label: "Statehouses", href: "/statehouse" },
    { label: "World and war powers", href: "/world" },
  ] },
  { title: "Shows", links: lineup.map((s) => ({ label: s.name, href: `/shows/${s.id}` })) },
  { title: "Reference", links: [
    { label: "Congressional Wiki", href: "/wiki" }, { label: "Explainers", href: "/explainers" }, { label: "Capitol live", href: "/capitol-live" },
    { label: "Search", href: "/search" },
    { label: "About and standards", href: "/about" }, { label: "Sources and methods", href: "/sources" },
  ] },
  { title: "You", links: [
    { label: "For you", href: "/" }, { label: "My representatives", href: "/my-reps" }, { label: "Alerts and settings", href: "/settings" },
    { label: "Sign in", href: "/sign-in" }, { label: "Get started", href: "/start" },
  ] },
];

export const BRANCHES: { kicker: string; title: string; links: NavLink[] }[] = [
  { kicker: "Article I", title: "The Floor", links: [
    { label: "The seat map", href: "/floor" }, { label: "Bills", href: "/floor#bills" },
    { label: "Committees", href: "/floor#committees" }, { label: "Money and elections", href: "/money" },
  ] },
  { kicker: "Article II", title: "White House", links: [
    { label: "The desk", href: "/white-house" }, { label: "The Cabinet", href: "/white-house/cabinet" },
    { label: "Executive actions", href: "/white-house#actions" }, { label: "Rules and comments", href: "/rules" },
  ] },
  { kicker: "Article III", title: "Courts", links: [
    { label: "The docket", href: "/courts" }, { label: "A case, tracked", href: "/courts#cases" },
    { label: "The justices", href: "/courts#justices" }, { label: "Federal judiciary", href: "/courts/federal" },
  ] },
  { kicker: "Amendment X", title: "Statehouses", links: [
    { label: "Your statehouse", href: "/statehouse" }, { label: "My representatives", href: "/my-reps" },
    { label: "For you", href: "/" }, { label: "Explainers", href: "/explainers" },
  ] },
];

export const SITE_NAME = "Shining Beacon Media";
/** What the site is, in one line: under the footer's wordmark and wherever a link to the site is described. */
export const SITE_LINE = "Federal, state and local government, covered from the record.";
