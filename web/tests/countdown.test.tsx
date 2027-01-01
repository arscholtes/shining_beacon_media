// The countdown to the next gavel: which chamber it counts to, the moment in Eastern time, and what it says.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Docket } from "../components/Docket.tsx";
import { NextGavel } from "../components/NextGavel.tsx";
import { easternInstant } from "../lib/dates.ts";
import type { Chamber } from "../lib/db/home.ts";
import { clockText, nextGavel } from "../lib/floor.ts";

const chamber = (fields: Partial<Chamber>): Chamber => ({
  body: "us-house", name: "U.S. House of Representatives", inSession: false, convenedAt: "2026-12-24T10:00:00", adjournedAt: "2026-12-24T10:04:00",
  nextConveneAt: "2026-12-28T10:30:00", nextIsProForma: false, sourceId: "house-floor-day", logAt: null, logSaid: null, ...fields,
});
const house = chamber({});
const senate = chamber({ body: "us-senate", name: "U.S. Senate", nextConveneAt: "2026-12-28T13:00:00", nextIsProForma: true });
const SUNDAY = new Date("2026-12-27T20:00:00Z");

describe("a time the floor sources write", () => {
  test("is read as Eastern, standard or daylight", () => {
    expect(new Date(easternInstant("2026-12-28T10:30:00")).toISOString()).toBe("2026-12-28T15:30:00.000Z");
    expect(new Date(easternInstant("2027-07-06T10:30:00")).toISOString()).toBe("2027-07-06T14:30:00.000Z");
    expect(new Date(easternInstant("2027-03-14T12:00:00")).toISOString()).toBe("2027-03-14T16:00:00.000Z");
  });
});

describe("the next gavel", () => {
  test("is the chamber due back first", () => {
    expect(nextGavel([senate, house], SUNDAY)).toEqual({ name: "U.S. House of Representatives", at: Date.parse("2026-12-28T15:30:00Z"), when: "Mon, Dec 28 at 10:30 AM ET" });
  });

  test("moves to the other chamber once the first is due, and says when a session is pro forma", () => {
    expect(nextGavel([house, senate], new Date("2026-12-28T15:30:00Z"))).toEqual({ name: "U.S. Senate", at: Date.parse("2026-12-28T18:00:00Z"), when: "Mon, Dec 28 at 1:00 PM ET (pro forma)" });
  });

  test("skips a chamber that is sitting, one with no published return, and one the Press Gallery's log speaks for", () => {
    expect(nextGavel([{ ...house, inSession: true }], SUNDAY)).toBeNull();
    expect(nextGavel([{ ...house, nextConveneAt: null }], SUNDAY)).toBeNull();
    expect(nextGavel([{ ...house, logAt: "2026-12-27T14:00:00", logSaid: "The Senate stands adjourned." }], SUNDAY)).toBeNull();
    expect(nextGavel([], SUNDAY)).toBeNull();
  });

  test("still has a chamber to count to after the new Congress begins", () => {
    const after = { ...house, nextConveneAt: "2027-01-05T12:00:00" };
    expect(nextGavel([after], new Date("2027-01-04T02:00:00Z"))?.when).toBe("Tue, Jan 5 at 12:00 PM ET");
  });
});

describe("the time left", () => {
  test("shows days only when there are some, and seconds only when asked", () => {
    expect(clockText(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000, true)).toBe("2d 03h 04m 05s");
    expect(clockText((19 * 3600 + 12 * 60 + 8) * 1000, true)).toBe("19h 12m 08s");
    expect(clockText((19 * 3600 + 12 * 60 + 8) * 1000, false)).toBe("19h 12m");
    expect(clockText(999, true)).toBe("0h 00m 00s");
  });
});

describe("the countdown on the page", () => {
  test("names the chamber and the time in words before any script runs, and hides the ticking digits from a screen reader", () => {
    const html = renderToStaticMarkup(<NextGavel gavel={nextGavel([house], SUNDAY)!} seconds from={null} />);
    expect(html).toContain("Next gavel");
    expect(html).toContain("U.S. House of Representatives");
    expect(html).toContain("Mon, Dec 28 at 10:30 AM ET");
    expect(html).toMatch(/aria-hidden="true"/);
    expect(html).not.toMatch(/\d+h \d+m/);
  });

  test("sits in the front page's docket, and is left out when no return is published", () => {
    const far = { ...house, nextConveneAt: "2099-01-05T12:00:00" };
    expect(renderToStaticMarkup(<Docket chambers={[far]} next={null} />)).toContain("Next gavel");
    expect(renderToStaticMarkup(<Docket chambers={[{ ...house, nextConveneAt: null }]} next={null} />)).not.toContain("Next gavel");
  });
});

describe("the gavel on the front page", () => {
  const gavel = { name: "U.S. House", at: Date.parse("2027-01-03T16:00:00Z"), when: "Sun, Jan 3 at 11:00 AM ET" };
  const from = gavel.at - (46 * 3600 + 61) * 1000;

  test("shows days, hours and minutes, with no seconds, from the moment the page was drawn", () => {
    const html = renderToStaticMarkup(<NextGavel gavel={gavel} seconds={false} from={from} />);
    expect(html).toContain('<span class="mono clock" aria-hidden="true">1d 22h 01m</span>');
  });

  test("is the one the docket draws", () => {
    const html = renderToStaticMarkup(<Docket chambers={[chamber({ nextConveneAt: "2099-01-05T12:00:00" })]} next={null} />);
    expect(html).toMatch(/<span class="mono clock" aria-hidden="true">\d+d \d\dh \d\dm<\/span>/);
  });

  test("keeps its seconds where a page asks for them", () => {
    expect(renderToStaticMarkup(<NextGavel gavel={gavel} seconds from={from} />)).toContain("1d 22h 01m 01s");
  });
});
