"use client";

import { useState, type ReactElement } from "react";
import { upsertCutoverLineAction } from "@/actions/cutover";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { CutoverStepProps } from "./types";

export function CutoverOtherItemsStep({
  context,
  onDraftChange,
  onValidationChange,
  onRefresh,
}: CutoverStepProps): ReactElement {
  const [direction, setDirection] = useState<"income" | "expense">("income");
  const [amountPkr, setAmountPkr] = useState("");
  const [reason, setReason] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(
    context.draft?.asOfDate ?? "",
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const otherLines = context.lines.filter((line) =>
    line.kind === "historical_other_income" ||
    line.kind === "historical_other_expense",
  );

  const handleAdd = async (): Promise<void> => {
    if (!context.draft) {
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);
    onValidationChange(null);

    const lineKind =
      direction === "income"
        ? "historical_other_income"
        : "historical_other_expense";

    try {
      const result = await upsertCutoverLineAction({
        groupId: context.groupId,
        batchId: context.draft.batchId,
        lineId: null,
        lineKind,
        amountPkr,
        effectiveDate,
        participantId: null,
        sourceReference: null,
        metadata: { reason },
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
      setReason("");
      onRefresh();
    } catch (error: unknown) {
      console.error("Cutover other line failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Other opening items</h2>
      <p className="text-sm text-slate-600">
        Supported other income or expense lines only. A reason is required; these
        cannot be used as balancing plugs.
      </p>
      {!context.draft ? (
        <p className="text-sm text-amber-800">Create the cutover draft first.</p>
      ) : (
        <>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Direction</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              value={direction}
              onChange={(event) =>
                setDirection(event.target.value as "income" | "expense")
              }
            >
              <option value="income">Other income</option>
              <option value="expense">Other expense</option>
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Amount (PKR)</span>
            <input
              inputMode="numeric"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              value={amountPkr}
              onChange={(event) => setAmountPkr(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Reason</span>
            <textarea
              className="min-h-24 w-full rounded-xl border border-slate-300 px-3 py-2"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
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
            disabled={isSubmitting || !reason.trim()}
            onClick={() => void handleAdd()}
            className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Add other line"}
          </button>
          {otherLines.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 text-sm">
              {otherLines.map((line) => (
                <li key={line.id} className="px-4 py-3">
                  Line {line.lineNo}: {line.kind.replaceAll("_", " ")} PKR{" "}
                  {line.amountPkr}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
