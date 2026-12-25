// Onboarding: an address becomes districts, districts become people, and what a reader ticks is what is kept.
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test, vi } from "vitest";
import { ALERT_KINDS } from "../lib/alerts.ts";
import { sql } from "../lib/db/client.ts";
import { redeemLink, requestLink, sessionFor } from "../lib/db/accounts.ts";
import { alertsOf, followsOf, locationOf, saveLocation, setAlerts, setFollows } from "../lib/db/reader.ts";
import { peopleFor, shows } from "../lib/db/record.ts";
import { districtsFor } from "../lib/geocoder.ts";
import { inRolledBackTransaction, seedIndiana, STATEHOUSE } from "./helpers/db.ts";

afterAll(() => sql.end());

const ADDRESS = "200 W Washington St, Indianapolis, IN 46204";
const recorded = readFileSync(new URL("./fixtures/geocode-indiana-statehouse.json", import.meta.url), "utf8");
const census = (body: string, status = 200) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(body, { status }));
const reader = async (tx: typeof sql) => (await sessionFor((await redeemLink(await requestLink("reader@example.org", tx), tx))!, tx))!.userId;

describe("a reader's address", () => {
  test("is sent to the Census geocoder once and comes back as districts", async () => {
    const fetcher = census(recorded);
    expect(await districtsFor(ADDRESS, fetcher)).toEqual(STATEHOUSE);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const asked = new URL(String(fetcher.mock.calls[0]![0]));
    expect(asked.origin + asked.pathname).toBe("https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress");
    expect(asked.searchParams.get("address")).toBe(ADDRESS);
  });

  test("is in no table and no log line once its districts are saved", () => inRolledBackTransaction(async (tx) => {
    const printed: string[] = [];
    const spies = (["log", "info", "warn", "error"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...args) => { printed.push(args.join(" ")); }));
    const user = await reader(tx);
    await saveLocation(user, (await districtsFor(ADDRESS, census(recorded)))!, tx);
    spies.forEach((spy) => spy.mockRestore());

    expect(await locationOf(user, tx)).toEqual([...STATEHOUSE].sort());
    for (const table of ["app_user", "login_link", "session", "user_location", "follow", "alert_pref"]) {
      const rows = await tx.unsafe<{ row: string }[]>(`select t::text as row from reader.${table} t`);
      expect(rows.map((r) => r.row).join(" ").toLowerCase(), table).not.toContain("washington");
    }
    expect(printed.join(" ").toLowerCase()).not.toContain("washington");
  }));

  test("the Census does not know is in no district", async () => {
    expect(await districtsFor("nowhere", census(JSON.stringify({ result: { addressMatches: [] } })))).toBeNull();
  });

  test("fails loudly, without repeating the address, when the geocoder does not answer", async () => {
    const failure = await districtsFor(ADDRESS, census("down", 503)).catch((e: Error) => e);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain("503");
    expect((failure as Error).message).not.toContain("Washington");
  });

  test("replaces the districts saved before", () => inRolledBackTransaction(async (tx) => {
    const user = await reader(tx);
    await saveLocation(user, STATEHOUSE, tx);
    await saveLocation(user, ["ocd-division/country:us/state:wy"], tx);
    expect(await locationOf(user, tx)).toEqual(["ocd-division/country:us/state:wy"]);
  }));
});

describe("the people who represent a set of districts", () => {
  test("are the sitting representative, both senators and both state legislators, by name", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    const people = await peopleFor(STATEHOUSE, "2026-11-24", tx);
    expect(people.filter((p) => p.seated).map((p) => [p.name, p.office])).toEqual([
      ["Rita Rep", "Representative"], ["Jo Junior", "Senator"], ["Sam Senior", "Senator"],
      ["Stella State", "State Senator"], ["Hal House", "State Representative"],
    ]);
  }));

  test("include a member-elect, marked as not yet seated with the day they are sworn in", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    const elect = (await peopleFor(STATEHOUSE, "2026-11-24", tx)).filter((p) => !p.seated);
    expect(elect).toEqual([expect.objectContaining({ id: "p-elect", name: "Erin Elect", startDate: "2027-01-03" })]);
  }));

  test("list a re-elected member once, as seated", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    await tx`insert into public_record.term (person_id, body_id, office, jurisdiction_id, district, party, start_date, end_date)
             values ('p-sen1', 'us-senate', 'Senator', ${STATEHOUSE[0]!}, null, 'R', '2029-01-03', '2035-01-03')`;
    const senior = (await peopleFor(STATEHOUSE, "2026-11-24", tx)).filter((p) => p.id === "p-sen1");
    expect(senior).toEqual([expect.objectContaining({ seated: true, startDate: "2023-01-03" })]);
  }));

  test("leave out former members, other districts and statewide executives", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    const ids = (await peopleFor(STATEHOUSE, "2026-11-24", tx)).map((p) => p.id);
    expect(ids).not.toContain("p-gone");
    expect(ids).not.toContain("p-other");
    expect(ids).not.toContain("p-gov");
  }));

  test("after the new Congress convenes, the member-elect is seated and the old member is gone", () => inRolledBackTransaction(async (tx) => {
    await seedIndiana(tx);
    const house = (await peopleFor(STATEHOUSE, "2027-01-03", tx)).filter((p) => p.office === "Representative");
    expect(house.map((p) => [p.id, p.seated])).toEqual([["p-elect", true]]);
  }));
});

describe("what a reader ticks", () => {
  test("is exactly what is kept when they finish, and a later choice replaces it", () => inRolledBackTransaction(async (tx) => {
    const user = await reader(tx);
    await setFollows(user, "person", ["p-rep", "p-sen1", "p-sen2"], tx);
    await setFollows(user, "person", ["p-rep", "p-ssen"], tx);
    await setFollows(user, "show", ["so-ordered"], tx);
    await setAlerts(user, ["rep_voted", "show_live"], tx);
    await setAlerts(user, ["rep_voted"], tx);

    expect(await followsOf(user, "person", tx)).toEqual(["p-rep", "p-ssen"]);
    expect(await followsOf(user, "show", tx)).toEqual(["so-ordered"]);
    expect(await alertsOf(user, tx)).toEqual(["rep_voted"]);
  }));

  test("is nothing until they tick it", () => inRolledBackTransaction(async (tx) => {
    const user = await reader(tx);
    expect(await followsOf(user, "person", tx)).toEqual([]);
    expect(await alertsOf(user, tx)).toEqual([]);
  }));
});

describe("what onboarding offers", () => {
  test("six kinds of alert, each one the alert system knows", () => inRolledBackTransaction(async (tx) => {
    const known = (await tx<{ id: string }[]>`select id from editorial.event_type`).map((r) => r.id);
    expect(ALERT_KINDS).toHaveLength(6);
    for (const kind of ALERT_KINDS) expect(known).toContain(kind.id);
  }));

  test("the seven shows, in the order every show board lists them", () => inRolledBackTransaction(async (tx) => {
    expect((await shows(tx)).map((s) => s.name)).toEqual([
      "Yea or Nay", "The Whip Count", "Faithfully Executed", "So Ordered", "The Several States", "Among Nations", "In Congress Assembled",
    ]);
  }));
});
