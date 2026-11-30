// The site map: which addresses have a page today, and which are designed but not built. docs/BUILD_BRIEF.md lists the artboard for each.

type Status = "built" | "planned";

// `:name` stands for one path segment and `:name*` for one or more (a member's Open States id has a slash). One address per line, grouped by the branch of work that builds it, with a
// comment between groups: a branch changes only its own group's lines, so branches never touch neighbouring lines and
// can merge in any order. tests/routes.test.ts checks that a page file exists exactly when a line says built.
export const SITE_MAP: [pattern: string, title: string, status: Status][] = [
  // The front page and accounts
  ["/", "Front page", "built"],
  ["/sign-in", "Sign in", "built"],
  ["/sign-in/confirm", "Confirm sign-in", "built"],
  ["/start", "Get started", "built"],
  ["/you", "For you", "built"],
  // Article I: the legislature
  ["/floor", "The Floor", "built"],
  ["/members/:id*", "Member", "built"],
  ["/bills/:id", "Bill", "built"],
  ["/votes/:id", "Roll call", "built"],
  ["/committees/:id", "Committee", "built"],
  // Article II: the White House
  ["/white-house", "White House", "planned"],
  ["/white-house/cabinet", "The Cabinet", "planned"],
  ["/white-house/actions/:id", "Executive action", "planned"],
  ["/rules", "Rules and comments", "planned"],
  // Article III: the courts
  ["/courts", "Courts", "planned"],
  ["/courts/cases/:id", "Case", "planned"],
  ["/courts/justices/:id", "Justice", "planned"],
  ["/courts/federal", "Federal judiciary", "planned"],
  // Amendment X: the statehouses
  ["/statehouse", "Statehouses", "planned"],
  // On air
  ["/shows", "Shows", "planned"],
  ["/shows/:id", "Show", "planned"],
  ["/live", "Live", "planned"],
  ["/capitol-live", "Capitol live", "planned"],
  // The record: the Congressional Wiki
  ["/wiki", "Congressional Wiki", "planned"],
  ["/wiki/:slug", "Wiki entry", "planned"],
  // Civics
  ["/explainers", "Explainers", "planned"],
  // Reader tools
  ["/search", "Search", "planned"],
  ["/calendar", "Calendar", "planned"],
  ["/my-reps", "My representatives", "planned"],
  ["/settings", "Alerts and settings", "planned"],
  // About and sources
  ["/about", "About and standards", "planned"],
  ["/sources", "Sources and methods", "planned"],
  ["/entries", "Entry types", "planned"],
  // Money and vote previews
  ["/money", "Money and elections", "planned"],
  ["/votes/:id/preview", "Vote preview", "planned"],
];

const MATCHERS = SITE_MAP.map(([pattern, title, status]) => ({
  title, status, test: new RegExp(`^${pattern.replace(/:[a-z]+\*/g, ".+").replace(/:[a-z]+/g, "[^/]+")}$`),
}));

const pathOf = (href: string) => href.split(/[?#]/)[0]!;
const entryFor = (href: string) => MATCHERS.find((m) => m.test.test(pathOf(href)));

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
