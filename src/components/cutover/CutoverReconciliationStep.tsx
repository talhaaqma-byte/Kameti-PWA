"use client";

import { useState, type ReactElement } from "react";
import { validateCutoverAction } from "@/actions/cutover";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import { CutoverAllocationPreview } from "./CutoverAllocationPreview";
import { CutoverReconciliation } from "./CutoverReconciliation";
import { CutoverValidationSummary } from "./CutoverValidationSummary";
import type { CutoverStepProps } from "./types";

export function CutoverReconciliationStep({
  context,
  onDraftChange,
  onValidationChange,
}: CutoverStepProps): ReactElement {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleValidate = async (): Promise<void> => {
    if (!context.draft) {
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const result = await validateCutoverAction({
        groupId: context.groupId,
        batchId: context.draft.batchId,
        expectedVersion: context.draft.version,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      onValidationChange(result.data);
      onDraftChange({
        ...context.draft,
        version: result.data.version ?? context.draft.version + 1,
        status: result.data.valid ? "validated" : "draft",
        inputHash: result.data.valid ? result.data.inputHash : null,
      });
    } catch (error: unknown) {
      console.error("Cutover validation failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const canContinue = context.validation?.valid === true;

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Reconciliation</h2>
      <p className="text-sm text-slate-600">
        Run validation to compare declared physical cash with computed ledger cash.
        Continue only when the difference is exactly PKR 0.
      </p>
      {!context.draft ? (
        <p className="text-sm text-amber-800">Create the cutover draft first.</p>
      ) : (
        <>
          <CutoverReconciliation
            validation={context.validation}
            declaredCashPkr={context.draft.declaredPhysicalCashPkr}
          />
          <CutoverAllocationPreview preview={context.validation?.preview ?? null} />
          <CutoverValidationSummary validation={context.validation} />
          {submitError ? (
            <p className="text-sm text-red-700" role="alert">
              {submitError}
            </p>
          ) : null}
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleValidate()}
            className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
          >
            {isSubmitting ? "Validating..." : "Validate cutover"}
          </button>
          {canContinue ? (
            <p className="text-sm text-emerald-700" role="status">
              Validation passed. Proceed to activation.
            </p>
          ) : (
            <p className="text-sm text-slate-600">
              Validation must pass with zero difference before activation.
            </p>
          )}
        </>
      )}
    </section>
  );
}
