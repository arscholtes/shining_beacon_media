// What is known about a topic, and the War Powers Resolution's clock counted from the fact that starts it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ReportClock } from "../components/ReportClock.tsx";
import { TopicFacts } from "../components/TopicFacts.tsx";
import type { TopicFact } from "../lib/db/topic.ts";
import { factWhen, warPowersClock } from "../lib/topic.ts";

const fact = (over: Partial<TopicFact>): TopicFact => ({
  id: 1, day: "2026-12-28", clock: "01:57", says: "A made-up strike hits a made-up port.", saidBy: "A. Made-up General, via Example News",
  source: "https://example.org/strike", step: null, ...over,
});
const strike = fact({ step: "hostilities" });

describe("when a fact happened", () => {
  test("is its day and Eastern time, or its day alone when no time is known", () => {
    expect(factWhen(strike)).toBe("Dec 28, 1:57 AM ET");
    expect(factWhen(fact({ clock: "12:05" }))).toBe("Dec 28, 12:05 PM ET");
    expect(factWhen(fact({ clock: null }))).toBe("Dec 28");
  });
});

describe("the law's clock", () => {
  test("gives 48 hours to report from the fact that starts it, then 60 days from when the report was due", () => {
    const clock = warPowersClock([fact({ id: 2 }), strike])!;
    expect(new Date(clock.reportDue).toISOString()).toBe("2026-12-30T06:57:00.000Z");
    expect(clock.reported).toBeNull();
    expect(clock.endBy).toBe("2027-02-28");
  });

  test("counts the 60 days from the report when it came before it was due, and never from later", () => {
    const report = (day: string, clock: string) => fact({ id: 3, day, clock, step: "report" });
    const early = warPowersClock([strike, report("2026-12-29", "18:00")])!;
    expect(new Date(early.reported!).toISOString()).toBe("2026-12-29T23:00:00.000Z");
    expect(early.endBy).toBe("2027-02-27");
    expect(warPowersClock([strike, report("2027-01-04", "09:00")])!.endBy).toBe("2027-02-28");
  });

  test("does not run for a topic with no such fact", () => {
    expect(warPowersClock([fact({})])).toBeNull();
    expect(warPowersClock([])).toBeNull();
  });
});

describe("the facts on a page", () => {
  const html = renderToStaticMarkup(<TopicFacts facts={[strike, fact({ id: 9, day: null, clock: null, saidBy: null, source: null, says: "What was in the building." })]} />);

  test("each say who says so, with the link", () => {
    expect(html).toContain("A made-up strike hits a made-up port.");
    expect(html).toContain('<a href="https://example.org/strike" rel="noreferrer">A. Made-up General, via Example News</a>');
  });

  test("end with what is not known, marked so", () => {
    expect(html.indexOf("Not known")).toBeGreaterThan(html.indexOf("made-up port"));
    expect(html).toContain("What was in the building.");
  });
});

describe("the clock as the page is served, before any script runs", () => {
  const served = (facts: TopicFact[], at: string) => renderToStaticMarkup(<ReportClock clock={warPowersClock(facts)!} asOf={Date.parse(at)} />);

  test("shows the time left at that moment", () => {
    expect(served([strike], "2026-12-28T20:14:00Z")).toContain("1d 10h 43m");
    expect(served([strike], "2026-12-28T20:14:00Z")).toContain("left for the president to report");
  });

  test("says the 48 hours are up once they are, and never that time is left", () => {
    const late = served([strike], "2026-12-30T06:57:00Z");
    expect(late).toContain("The 48 hours are up.");
    expect(late).not.toContain("left for the president");
  });

  test("says when the report was made once a fact does", () => {
    expect(served([strike, fact({ id: 3, day: "2026-12-29", clock: "18:00", step: "report" })], "2026-12-31T00:00:00Z")).toContain("Tue, Dec 29 at 6:00 PM ET");
  });
});
