// What a "Select all" box shows for a list of checkboxes, and what ticking it does.

export type SelectAllState = { checked: boolean; indeterminate: boolean };

/** @return [SelectAllState] ticked when every box is, partly ticked when some are, clear when none is or the list is empty */
export function selectAllState(ticked: boolean[]): SelectAllState {
  const count = ticked.filter(Boolean).length;
  return { checked: count > 0 && count === ticked.length, indeterminate: count > 0 && count < ticked.length };
}

/** @return [boolean] what ticking Select all sets every box to: ticked, unless every box already is */
export function toggledAll(ticked: boolean[]): boolean {
  return !(ticked.length > 0 && ticked.every(Boolean));
}
