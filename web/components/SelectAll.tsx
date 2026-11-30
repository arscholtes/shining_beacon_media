"use client";

import { useCallback, useEffect, useRef } from "react";
import { selectAllState, toggledAll } from "../lib/selectAll.ts";

/** A "Select all" box for the checkboxes named `name` in the same form. It follows them as they are ticked one by one, shows
 * a partly-ticked state when only some are, and is not itself sent with the form. */
export function SelectAll({ name, label = "Select all" }: { name: string; label?: string }) {
  const box = useRef<HTMLInputElement>(null);
  const boxes = useCallback(
    () => [...(box.current?.form?.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][name="${name}"]`) ?? [])], [name]);
  const sync = useCallback(() => {
    if (!box.current) return;
    const state = selectAllState(boxes().map((b) => b.checked));
    box.current.checked = state.checked;
    box.current.indeterminate = state.indeterminate;
  }, [boxes]);

  useEffect(() => {
    const form = box.current?.form;
    sync();
    form?.addEventListener("change", sync);
    return () => form?.removeEventListener("change", sync);
  }, [sync]);

  return (
    <label>
      <input ref={box} type="checkbox" onChange={() => {
        const to = toggledAll(boxes().map((b) => b.checked));
        for (const b of boxes()) b.checked = to;
        sync();
      }} />
      <span><span className="name">{label}</span></span>
    </label>
  );
}
