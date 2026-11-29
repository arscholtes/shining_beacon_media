// The site map: which addresses have a page today, and which are designed but not built. docs/BUILD_BRIEF.md lists the artboard for each.

const BUILT = ["/", "/sign-in", "/sign-in/confirm", "/start", "/you"];

// `:name` stands for one path segment.
const PLANNED: [pattern: string, title: string][] = [
  ["/floor", "The Floor"],
  ["/members/:id", "Member"],
  ["/bills/:id", "Bill"],
  ["/votes/:id", "Roll call"],
  ["/votes/:id/preview", "Vote preview"],
  ["/committees/:id", "Committee"],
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

/** @return [boolean] whether an address has a page that works today */
export function isBuilt(href: string): boolean {
  return BUILT.includes(pathOf(href));
}

/** @return [{ title: string } | null] what a designed page will be called, or null when the site map has no such address */
export function plannedPage(href: string): { title: string } | null {
  const path = pathOf(href);
  const hit = MATCHERS.find((m) => m.test.test(path));
  return hit ? { title: hit.title } : null;
}
