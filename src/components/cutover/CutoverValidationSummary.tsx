import type { ReactElement } from "react";
import type { CutoverValidation } from "@/types/cutover";

interface CutoverValidationSummaryProps {
  validation: CutoverValidation | null;
}

export function CutoverValidationSummary({
  validation,
}: CutoverValidationSummaryProps): ReactElement | null {
  if (!validation || validation.issues.length === 0) {
    return null;
  }

  return (
    <section
      aria-live="polite"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
    >
      <h3 className="text-sm font-semibold text-amber-950">
        Validation issues
      </h3>
      <ul className="mt-2 space-y-1 text-sm text-amber-900">
        {validation.issues.map((issue, index) => (
          <li key={`${issue.code}-${issue.lineId ?? index}`}>
            {issue.code.replaceAll("_", " ")}
            {issue.field ? ` (${issue.field})` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}
