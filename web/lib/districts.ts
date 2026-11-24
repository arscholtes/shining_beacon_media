// Turns a Census geocoder answer into Open Civic Data division ids, the ids the collectors file terms under.
// Response format: https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html

type Geography = { GEOID?: string; BASENAME?: string; STUSAB?: string };
export type GeocoderAnswer = { result: { addressMatches: { geographies: Record<string, Geography[]> }[] } };

const NOT_STATES: Record<string, string> = { dc: "district:dc", pr: "territory:pr", gu: "territory:gu", vi: "territory:vi", as: "territory:as", mp: "territory:mp" };

// Layer names start with a Congress number or a year that changes ("120th Congressional Districts").
const layer = (geographies: Record<string, Geography[]>, ending: string) =>
  Object.entries(geographies).find(([name]) => name.endsWith(ending))?.[1][0];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/**
 * @param answer [GeocoderAnswer] the geocoder's JSON for one address
 * @return [string[] | null] the state and each district the address is in; null unless exactly one address matched
 */
export function divisionsFrom(answer: GeocoderAnswer): string[] | null {
  const matches = answer.result.addressMatches;
  if (matches.length !== 1) return null;
  const { geographies } = matches[0]!;
  const abbr = geographies.States![0]!.STUSAB!.toLowerCase();
  const state = `ocd-division/country:us/${NOT_STATES[abbr] ?? `state:${abbr}`}`;
  const divisions = [state];

  const house = layer(geographies, "Congressional Districts");
  if (house) {
    // The last two digits of the id are the district; 00 is a single-seat state and 98 a non-voting delegate.
    const number = Number(house.GEOID!.slice(-2));
    divisions.push(`${state}/cd:${number === 98 ? 0 : number}`);
  }
  const upper = layer(geographies, "State Legislative Districts - Upper");
  if (upper) divisions.push(`${state}/sldu:${slug(upper.BASENAME!)}`);
  const lower = layer(geographies, "State Legislative Districts - Lower");
  if (lower) divisions.push(`${state}/sldl:${slug(lower.BASENAME!)}`);
  return divisions;
}
