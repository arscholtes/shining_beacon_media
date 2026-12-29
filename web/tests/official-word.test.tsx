// The government's own notices on a topic: their titles word for word, and how fresh the list is.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { OfficialWord } from "../components/OfficialWord.tsx";
import type { Official } from "../lib/db/topic.ts";

const at = (time: string) => Date.parse(`2026-12-28T${time}:00-05:00`);
const official: Official = {
  notices: [{ url: "https://example.org/n", title: "A made-up fact sheet", office: "Made-up Office", day: "2026-12-28", clock: "13:54" }],
  offices: [{ name: "Made-up Office", answered: at("15:15"), page: "https://example.org/made-up" }, { name: "Second Office", answered: at("15:15"), page: "https://example.org/second" }],
};
const show = (over: Partial<Official> = {}) => renderToStaticMarkup(<OfficialWord official={{ ...official, ...over }} />);

describe("the government's notices", () => {
  test("give the title word for word, the office, the time and the link", () => {
    const html = show();
    expect(html).toContain('<a href="https://example.org/n" rel="noreferrer">A made-up fact sheet</a>');
    expect(html).toContain("Made-up Office");
    expect(html).toContain("Dec 28, 1:54 PM ET");
  });

  test("say these are one side's statements, and when they were last checked", () => {
    expect(show()).toContain("These are the government’s own words, not ours.");
    expect(show()).toContain("Checked Mon, Dec 28 at 3:15 PM ET, every 15 minutes.");
  });

  test("name an office that has stopped answering, or never has, and link its own page", () => {
    expect(show()).not.toContain("No answer");
    const html = show({ offices: [...official.offices, { name: "Slow Office", answered: at("13:02"), page: "https://example.org/slow" }, { name: "Silent Office", answered: null, page: "https://example.org/silent" }] });
    expect(html).toContain('No answer from Slow Office since Mon, Dec 28 at 1:02 PM ET. <a href="https://example.org/slow" rel="noreferrer">Read Slow Office’s own page</a>');
    expect(html).toContain('No answer from Silent Office yet. <a href="https://example.org/silent" rel="noreferrer">Read Silent Office’s own page</a>');
    expect(html).not.toContain("https://example.org/made-up");
  });

  test("say so when no notice mentions the topic, or nothing has been checked", () => {
    expect(show({ notices: [] })).toContain("No notice names it yet.");
    expect(show({ notices: [], offices: [] })).toContain("Not checked yet.");
  });
});
