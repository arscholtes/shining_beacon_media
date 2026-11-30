// When the next federal general election falls: by law, the Tuesday after the first Monday in November of an even year.

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** @return [string] the federal general election day of the year, YYYY-MM-DD */
function electionDay(year: number): string {
  const first = new Date(Date.UTC(year, 10, 1));
  const firstMonday = 1 + ((8 - first.getUTCDay()) % 7);
  return iso(new Date(Date.UTC(year, 10, firstMonday + 1)));
}

/** @return [string] the next federal general election on or after the day, YYYY-MM-DD */
export function nextFederalElection(day: string): string {
  let year = Number(day.slice(0, 4));
  if (year % 2 === 1) year += 1;
  return electionDay(year) >= day ? electionDay(year) : electionDay(year + 2);
}
