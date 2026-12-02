// How a bill's page words what the record holds. The source's summary is shown as plain text: none of its markup reaches the page.

export type SummaryBlock = { kind: "p" | "li"; text: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
const BREAK = "\u0000";
const ITEM = "\u0001";

/** @return [string] the text with its named and numeric character entities decoded */
function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1]?.toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** @return [SummaryBlock[]] the source's summary as paragraphs and list items of plain text, empty when there is none */
export function summaryBlocks(html: string | null): SummaryBlock[] {
  if (!html) return [];
  const marked = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")                 // never carried onto our page, contents and all
    .replace(/<li\b[^>]*>/gi, BREAK + ITEM)                               // a list item starts a block of its own
    .replace(/<\/?(p|div|ul|ol|li|br|tr|h[1-6]|blockquote)\b[^>]*>/gi, BREAK)  // other block edges end one
    .replace(/<[^>]*>/g, "");                                             // every other tag, broken ones included
  return marked.split(BREAK)
    .map((part) => ({ kind: part.startsWith(ITEM) ? "li" as const : "p" as const, text: decode(part.replace(ITEM, "")).replace(/\s+/g, " ").trim() }))
    .filter((block) => block.text);
}

/** @return [string] "1st", "22nd", "113th" */
export function ordinal(n: number): string {
  const suffix = [11, 12, 13].includes(n % 100) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}

// congress.gov's word for each kind of bill in its addresses, as GovInfo's legislationUrl uses them.
const CONGRESS_GOV_KIND: Record<string, string> = {
  hr: "house-bill", s: "senate-bill", hjres: "house-joint-resolution", sjres: "senate-joint-resolution",
  hconres: "house-concurrent-resolution", sconres: "senate-concurrent-resolution", hres: "house-resolution", sres: "senate-resolution",
};
const CONGRESS_GOV_FIRST = 93; // congress.gov's bill records begin with the 93rd Congress (1973)

/**
 * @param id [string] a bill id, us-<congress>-<kind>-<number>
 * @return [string | null] the bill's page on congress.gov, in the form GovInfo's legislationUrl gives; null before the 93rd Congress
 */
export function congressGovUrl(id: string): string | null {
  const [, congress, kind, number] = id.split("-");
  const n = Number(congress);
  return n >= CONGRESS_GOV_FIRST ? `https://www.congress.gov/bill/${ordinal(n)}-congress/${CONGRESS_GOV_KIND[kind!]}/${number}` : null;
}

/** @return [string] "119th Congress" */
export function congressName(n: number): string {
  return `${ordinal(n)} Congress`;
}

const SHORT: [string, string][] = [["Democrat", "D"], ["Republican", "R"], ["Independent", "I"]];

/** @return [string] cosponsors by party, Democrats, Republicans and independents first, any other party by its name */
export function partySplit(parties: Record<string, number>): string {
  const known = SHORT.filter(([name]) => parties[name]).map(([name, letter]) => `${parties[name]} ${letter}`);
  const others = Object.entries(parties).filter(([name]) => !SHORT.some(([n]) => n === name)).map(([name, n]) => `${n} ${name}`);
  return [...known, ...others].join(" · ");
}
