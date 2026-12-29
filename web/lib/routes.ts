// The site map: which addresses have a page today, and which are designed but not built. docs/BUILD_BRIEF.md lists the artboard for each.
import { FLOOR_CHAMBERS } from "./floor.ts";

type Status = "built" | "planned";

// `:name` stands for one path segment and `:name*` for one or more (a member's Open States id has a slash). One address per line, grouped by the branch of work that builds it, with a
// comment between groups: a branch changes only its own group's lines, so branches never touch neighbouring lines and
// can merge in any order. tests/routes.test.ts checks that a page file exists exactly when a line says built.
export const SITE_MAP: [pattern: string, title: string, status: Status][] = [
  // The front page and accounts
  ["/", "Front page", "built"],
  ["/sign-in", "Sign in", "built"],
  ["/sign-in/confirm", "Confirm sign-in", "built"],
  ["/sign-up", "Create an account", "built"],
  ["/start", "Get started", "built"],
  ["/you", "For you", "built"],
  // Article I: the legislature
  ["/floor", "The Floor", "built"],
  ["/members/:id*", "Member", "built"],
  ["/bills/:id", "Bill", "built"],
  ["/votes/:id", "Roll call", "built"],
  ["/articles/:id", "Article", "built"],
  ["/committees/:id", "Committee", "built"],
  // Article II: the White House
  ["/white-house", "White House", "built"],
  ["/white-house/cabinet", "The Cabinet", "built"],
  ["/white-house/actions/:id", "Executive action", "planned"],
  ["/rules", "Rules and comments", "built"],
  // Article III: the courts
  ["/courts", "Courts", "built"],
  ["/courts/cases/:id", "Case", "planned"],
  ["/courts/justices/:id", "Justice", "built"],
  ["/courts/federal", "Federal judiciary", "built"],
  // Amendment X: the statehouses
  ["/statehouse", "Statehouses", "built"],
  // On air
  ["/shows", "Shows", "built"],
  ["/shows/:id", "Show", "built"],
  ["/live", "Live", "built"],
  ["/capitol-live", "Capitol live", "built"],
  ["/backstage", "Backstage", "built"],
  // The record: the Congressional Wiki
  ["/wiki", "Congressional Wiki", "built"],
  ["/wiki/:slug", "Wiki entry", "built"],
  // Civics
  ["/explainers", "Explainers", "built"],
  // Reader tools
  ["/search", "Search", "built"],
  ["/calendar", "Calendar", "built"],
  ["/my-reps", "My representatives", "built"],
  ["/settings", "Alerts and settings", "built"],
  // About and sources
  ["/about", "About and standards", "built"],
  ["/sources", "Sources and methods", "built"],
  ["/entries", "Entry types", "built"],
  // The broadcast graphics, which OBS loads; no page of the site links to them
  ["/broadcast/yea-or-nay/:scene", "Yea or Nay broadcast scene", "built"],
  ["/broadcast/lighthouse/:page", "Lighthouse broadcast scene", "built"],
  ["/broadcast/skit/:date", "A Backstage skit, to film", "built"],
  // The admin, which answers only on its own address; no page of the site links to it
  ["/admin", "Admin", "built"],
  // Money and vote previews
  ["/money", "Money and elections", "built"],
  ["/votes/:id/preview", "Vote preview", "planned"],
  // The world desk and its War Monitor
  ["/world", "World", "built"],
  ["/world/war-monitor", "War Monitor", "built"],
];

const MATCHERS = SITE_MAP.map(([pattern, title, status]) => ({
  title, status, test: new RegExp(`^${pattern.replace(/:[a-z]+\*/g, ".+").replace(/:[a-z]+/g, "[^/]+")}$`),
}));

const pathOf = (href: string) => href.split(/[?#]/)[0]!;
const entryFor = (href: string) => MATCHERS.find((m) => m.test.test(pathOf(href)));

/** The highest page an address may ask for: past every list the site pages through, and a whole-number OFFSET. */
const MAX_PAGE = 10_000;

/** @return [number] the page an address's `page` names: a whole number from 1 to 10,000, and 1 when it names none */
export function pageNumber(raw: string | string[] | undefined): number {
  const page = Math.trunc(Number(raw));
  return page >= 1 ? Math.min(page, MAX_PAGE) : 1;
}

/** @return [boolean] whether an address has a page that works today */
export function isBuilt(href: string): boolean {
  return entryFor(href)?.status === "built";
}

/** @return [{ title: string } | null] what a designed page will be called, or null when it is built or the site map has no such address */
export function plannedPage(href: string): { title: string } | null {
  const entry = entryFor(href);
  return entry?.status === "planned" ? { title: entry.title } : null;
}

/** @return [string] a committee's address; an Open States id holds a slash, so the id is encoded as one path segment */
export function committeeHref(id: string): string {
  return `/committees/${encodeURIComponent(id)}`;
}

/**
 * @param bodyId [string | null] the committee's chamber
 * @param stateCode [string | null] that chamber's state, two lower-case letters
 * @return [string | null] where the committee's chamber is shown: the floor's committees for a chamber the floor shows, the chamber
 *   on the statehouse page for any other, or null for a committee with no chamber
 */
export function committeeHome(bodyId: string | null, stateCode: string | null): string | null {
  if (!bodyId) return null;
  if (FLOOR_CHAMBERS.some((c) => c.id === bodyId)) return `/floor${bodyId === "us-house" ? "" : `?chamber=${bodyId}`}#committees`;
  return `/statehouse?state=${stateCode}&chamber=${encodeURIComponent(bodyId)}`;
}
