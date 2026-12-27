// How the lineup reads wherever it is listed: no time slot, since the schedule is not set, and a show with nothing
// published yet says it is in development.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ShowStatus } from "../components/ShowStatus.tsx";
import { lineupTitle } from "../lib/shows.ts";

const show = { id: "among-nations", name: "Among Nations", covers: "Treaties, war powers, arms and aid" };

describe("a show in the lineup", () => {
  test("with nothing published says it is in development and coming soon", () => {
    expect(renderToStaticMarkup(<ShowStatus show={{ ...show, published: false }} />)).toContain("In development · coming soon");
  });

  test("with a published episode says nothing about when it airs", () => {
    expect(renderToStaticMarkup(<ShowStatus show={{ ...show, published: true }} />)).toBe("");
  });
});

describe("the lineup's heading", () => {
  test.each([[7, "Seven shows"], [6, "Six shows"], [1, "One show"]])("for %i shows is %s", (count, title) => {
    expect(lineupTitle(count)).toBe(title);
  });
});
