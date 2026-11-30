// What a "Select all" box shows for a list of checkboxes, and what ticking it does.
import { describe, expect, test } from "vitest";
import { selectAllState, toggledAll } from "../lib/selectAll.ts";

describe("a Select all box", () => {
  test("is ticked when every box is, clear when none is, and partly ticked when some are", () => {
    expect(selectAllState([true, true, true])).toEqual({ checked: true, indeterminate: false });
    expect(selectAllState([false, false])).toEqual({ checked: false, indeterminate: false });
    expect(selectAllState([true, false, true])).toEqual({ checked: false, indeterminate: true });
  });

  test("is clear for an empty list", () => {
    expect(selectAllState([])).toEqual({ checked: false, indeterminate: false });
  });
});

describe("ticking Select all", () => {
  test("ticks every box unless every box is already ticked, which clears them", () => {
    expect(toggledAll([false, false])).toBe(true);
    expect(toggledAll([true, false])).toBe(true);
    expect(toggledAll([true, true])).toBe(false);
  });
});
