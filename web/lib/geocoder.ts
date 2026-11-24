// Asks the Census Bureau which districts an address is in. The address is used for this one request and kept nowhere.
// https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html
import { divisionsFrom, type GeocoderAnswer } from "./districts.ts";

const ENDPOINT = "https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress";

/**
 * @param address [string] a street address on one line
 * @return [Promise<string[] | null>] its district ids, or null when the Census does not match it to exactly one address
 * @throws when the geocoder does not answer; the message never repeats the address
 */
export async function districtsFor(address: string, fetcher: typeof fetch = fetch): Promise<string[] | null> {
  const query = new URLSearchParams({ address, benchmark: "Public_AR_Current", vintage: "Current_Current", format: "json" });
  const response = await fetcher(`${ENDPOINT}?${query}`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`the Census geocoder answered ${response.status}`);
  return divisionsFrom((await response.json()) as GeocoderAnswer);
}
