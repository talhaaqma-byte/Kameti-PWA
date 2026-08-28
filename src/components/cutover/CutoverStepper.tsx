import type { ReactElement } from "react";
import {
  CUTOVER_STEP_ORDER,
  type CutoverStepId,
} from "@/types/cutover";

const STEP_LABELS: Record<CutoverStepId, string> = {
  overview: "Overview",
  "people-shares": "People",
  "cycles-awards": "Cycles",
  contributions: "Contributions",
  payouts: "Payouts",
  loans: "Loans",
  "other-items": "Other",
  reconciliation: "Reconcile",
  activate: "Activate",
};

interface CutoverStepperProps {
  currentStep: CutoverStepId;
}

export function CutoverStepper({
  currentStep,
}: CutoverStepperProps): ReactElement {
  const currentIndex = CUTOVER_STEP_ORDER.indexOf(currentStep);

  return (
    <nav aria-label="Cutover steps" className="overflow-x-auto">
      <ol className="flex min-w-max gap-2 pb-2">
        {CUTOVER_STEP_ORDER.map((stepId, index) => {
          const isCurrent = stepId === currentStep;
          const isComplete = index < currentIndex;

          return (
            <li
              key={stepId}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isCurrent
                  ? "bg-emerald-700 text-white"
                  : isComplete
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {STEP_LABELS[stepId]}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
