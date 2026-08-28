"use client";

import { useState, type ReactElement } from "react";
import { upsertCutoverLineAction } from "@/actions/cutover";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { CutoverParticipantOption } from "@/types/cutover";
import type { UUID } from "@/types/domain";
import { linesOfKind, type CutoverStepProps } from "./types";

interface CutoverLoansStepProps extends CutoverStepProps {
  participants: CutoverParticipantOption[];
}

export function CutoverLoansStep({
  context,
  participants,
  onDraftChange,
  onValidationChange,
  onRefresh,
}: CutoverLoansStepProps): ReactElement {
  const [participantId, setParticipantId] = useState(participants[0]?.id ?? "");
  const [loanNumber, setLoanNumber] = useState("");
  const [amountPkr, setAmountPkr] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(
    context.draft?.asOfDate ?? "",
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loanLines = linesOfKind(context.lines, "loan_outstanding");

  const handleAdd = async (): Promise<void> => {
    if (!context.draft) {
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);
    onValidationChange(null);

    try {
      const result = await upsertCutoverLineAction({
        groupId: context.groupId,
        batchId: context.draft.batchId,
        lineId: null,
        lineKind: "loan_outstanding",
        amountPkr,
        effectiveDate,
        participantId,
        sourceReference: null,
        metadata: { loanNumber },
        expectedBatchVersion: context.draft.version,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      onDraftChange({
        ...context.draft,
        version: result.data.version,
        status: "draft",
        inputHash: null,
      });
      setAmountPkr("");
      setLoanNumber("");
      onRefresh();
    } catch (error: unknown) {
      console.error("Cutover loan line failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Loans</h2>
      <p className="text-sm text-slate-600">
        Import net outstanding principal only. Repayment history is not recreated.
      </p>
      {!context.draft ? (
        <p className="text-sm text-amber-800">Create the cutover draft first.</p>
      ) : (
        <>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Borrower</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              value={participantId}
              onChange={(event) => setParticipantId(event.target.value as UUID)}
            >
              {participants.map((participant) => (
                <option key={participant.id} value={participant.id}>
                  {participant.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Loan number</span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              value={loanNumber}
              onChange={(event) => setLoanNumber(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Outstanding principal (PKR)</span>
            <input
              inputMode="numeric"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              value={amountPkr}
              onChange={(event) => setAmountPkr(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Effective date</span>
            <input
              type="date"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              value={effectiveDate}
              onChange={(event) => setEffectiveDate(event.target.value)}
            />
          </label>
          {submitError ? (
            <p className="text-sm text-red-700" role="alert">
              {submitError}
            </p>
          ) : null}
          <button
            type="button"
            disabled={isSubmitting || !loanNumber.trim()}
            onClick={() => void handleAdd()}
            className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Add loan line"}
          </button>
          {loanLines.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 text-sm">
              {loanLines.map((line) => (
                <li key={line.id} className="px-4 py-3">
                  Line {line.lineNo}: PKR {line.amountPkr}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
