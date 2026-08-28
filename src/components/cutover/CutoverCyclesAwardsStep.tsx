"use client";

import Link from "next/link";
import { useState, type ReactElement } from "react";
import { upsertCutoverLineAction } from "@/actions/cutover";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type {
  CutoverCycleOption,
  CutoverPositionOption,
} from "@/types/cutover";
import type { UUID } from "@/types/domain";
import { linesOfKind, type CutoverStepProps } from "./types";

interface CutoverCyclesAwardsStepProps extends CutoverStepProps {
  cycles: CutoverCycleOption[];
  positions: CutoverPositionOption[];
}

export function CutoverCyclesAwardsStep({
  context,
  cycles,
  positions,
  onDraftChange,
  onValidationChange,
  onRefresh,
}: CutoverCyclesAwardsStepProps): ReactElement {
  const [cycleId, setCycleId] = useState(cycles[0]?.id ?? "");
  const [selectedPositions, setSelectedPositions] = useState<string[]>([]);
  const [amountPkr, setAmountPkr] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(
    context.draft?.asOfDate ?? "",
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const awardLines = linesOfKind(context.lines, "historical_award");

  const togglePosition = (positionId: string): void => {
    setSelectedPositions((current) =>
      current.includes(positionId)
        ? current.filter((id) => id !== positionId)
        : [...current, positionId],
    );
  };

  const handleAddAward = async (): Promise<void> => {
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
        lineKind: "historical_award",
        amountPkr,
        effectiveDate,
        participantId: null,
        sourceReference: null,
        metadata: { cycleId, positionIds: selectedPositions },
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
      setSelectedPositions([]);
      onRefresh();
    } catch (error: unknown) {
      console.error("Cutover award line failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Cycles and awards</h2>
      <p className="text-sm text-slate-600">
        Configure cycles first, then add historical award lines for positions won
        before cutover.
      </p>
      <Link
        href={`/${context.locale}/kameti/cycles`}
        className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800"
      >
        Manage cycles
      </Link>

      {!context.draft ? (
        <p className="text-sm text-amber-800">Create the cutover draft first.</p>
      ) : (
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Add award line</h3>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Cycle</span>
            <select
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              value={cycleId}
              onChange={(event) => setCycleId(event.target.value as UUID)}
            >
              {cycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  Cycle {cycle.cycleNo} ({cycle.startDate} – {cycle.endDate})
                </option>
              ))}
            </select>
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-800">Positions</legend>
            {positions.map((position) => (
              <label key={position.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selectedPositions.includes(position.id)}
                  onChange={() => togglePosition(position.id)}
                />
                {position.positionCode} ({position.dailyRatePkr} PKR/day)
              </label>
            ))}
          </fieldset>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Award amount (PKR)</span>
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
            disabled={isSubmitting || selectedPositions.length === 0}
            onClick={() => void handleAddAward()}
            className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Add award line"}
          </button>
          {awardLines.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 text-sm">
              {awardLines.map((line) => (
                <li key={line.id} className="px-4 py-3">
                  Line {line.lineNo}: PKR {line.amountPkr}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}
