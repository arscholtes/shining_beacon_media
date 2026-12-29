"use client";
import { useSyncExternalStore } from "react";
import { NOTHING, stage, type Stage } from "../lib/stage.ts";

/** @return [Stage] what is on the studio's stage now */
export function useStage(): Stage {
  return useSyncExternalStore(stage.subscribe, stage.get, () => NOTHING);
}
