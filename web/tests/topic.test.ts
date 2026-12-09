// The sentence a topic's page gives its dated fact in.
import { describe, expect, test } from "vitest";
import { keyDateLine } from "../lib/topic.ts";

describe("a topic's dated fact", () => {
  test("says what the date is, the date, and how far off it is", () => {
    expect(keyDateLine("Funding runs through", "2026-12-11", "2026-12-09")).toBe("Funding runs through December 11, 2026, 2 days from today.");
    expect(keyDateLine("Funding runs through", "2026-12-11", "2026-12-10")).toBe("Funding runs through December 11, 2026, tomorrow.");
  });

  test("says so when the date is today or has passed", () => {
    expect(keyDateLine("Funding runs through", "2026-12-11", "2026-12-11")).toBe("Funding runs through December 11, 2026, today.");
    expect(keyDateLine("Funding runs through", "2026-12-11", "2026-12-12")).toBe("Funding runs through December 11, 2026, yesterday.");
    expect(keyDateLine("Funding runs through", "2026-12-11", "2026-12-20")).toBe("Funding runs through December 11, 2026, 9 days ago.");
  });
});
