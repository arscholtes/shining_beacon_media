import type { CSSProperties } from "react";
import { PlayInView } from "./PlayInView.tsx";

const STEPS = ["Introduced", "Passed one chamber", "Passed both chambers", "Sent to the President", "Became law"];

/**
 * The five steps a bill goes through, drawn from the first to the one it has reached.
 * @param step [number] the step public_record.bill_status puts the bill at, from 1
 */
export function BillPath({ step }: { step: number }) {
  return (
    <PlayInView><ol>
      {STEPS.map((name, i) => (
        <li key={name} className={i + 1 < step ? "done" : i + 1 === step ? "now" : ""} aria-current={i + 1 === step ? "step" : undefined} style={{ "--i": i } as CSSProperties}>
          <span className="mono">{String(i + 1).padStart(2, "0")}</span><span>{name}</span>
        </li>
      ))}
    </ol></PlayInView>
  );
}
