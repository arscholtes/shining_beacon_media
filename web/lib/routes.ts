// The site map: which addresses have a page today, and which are designed but not built. docs/BUILD_BRIEF.md lists the artboard for each.

// `:name` stands for one path segment, here and in PLANNED.
const BUILT = ["/", "/sign-in", "/sign-in/confirm", "/start", "/you", "/members/:id", "/bills/:id", "/votes/:id", "/floor", "/committees/:id"];

// `:name` stands for one path segment.
const PLANNED: [pattern: string, title: string][] = [
  ["/votes/:id/preview", "Vote preview"],
  ["/white-house", "White House"],
  ["/white-house/cabinet", "The Cabinet"],
  ["/white-house/actions/:id", "Executive action"],
  ["/rules", "Rules and comments"],
  ["/courts", "Courts"],
  ["/courts/cases/:id", "Case"],
  ["/courts/justices/:id", "Justice"],
  ["/courts/federal", "Federal judiciary"],
  ["/statehouse", "Statehouses"],
  ["/shows", "Shows"],
  ["/shows/:id", "Show"],
  ["/live", "Live"],
  ["/capitol-live", "Capitol live"],
  ["/wiki", "Congressional Wiki"],
  ["/wiki/:slug", "Wiki entry"],
  ["/explainers", "Explainers"],
  ["/search", "Search"],
  ["/calendar", "Calendar"],
  ["/money", "Money and elections"],
  ["/my-reps", "My representatives"],
  ["/settings", "Alerts and settings"],
  ["/about", "About and standards"],
  ["/sources", "Sources and methods"],
  ["/entries", "Entry types"],
];

const MATCHERS = PLANNED.map(([pattern, title]) => ({
  title, test: new RegExp(`^${pattern.replace(/:[a-z]+/g, "[^/]+")}$`),
}));

const pathOf = (href: string) => href.split(/[?#]/)[0]!;

const BUILT_MATCHERS = BUILT.map((pattern) => new RegExp(`^${pattern.replace(/:[a-z]+/g, "[^/]+")}$`));

/** @return [boolean] whether an address has a page that works today */
export function isBuilt(href: string): boolean {
  const path = pathOf(href);
  return BUILT_MATCHERS.some((m) => m.test(path));
}

/** @return [{ title: string } | null] what a designed page will be called, or null when the site map has no such address */
export function plannedPage(href: string): { title: string } | null {
  const path = pathOf(href);
  const hit = MATCHERS.find((m) => m.test.test(path));
  return hit ? { title: hit.title } : null;
}

/** @return [string] a committee's address; an Open States id holds a slash, so the id is encoded as one path segment */
export function committeeHref(id: string): string {
  return `/committees/${encodeURIComponent(id)}`;
}
