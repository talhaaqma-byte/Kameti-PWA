"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { activateCutoverAction } from "@/actions/cutover";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import { CUTOVER_ACTIVATION_TOKEN } from "@/types/cutover";
import type { CutoverStepProps } from "./types";

export function CutoverActivationStep({
  context,
}: CutoverStepProps): ReactElement {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canActivate =
    context.draft?.status === "validated" &&
    context.validation?.valid === true &&
    context.validation.inputHash.length === 64;

  const handleActivate = async (): Promise<void> => {
    if (!context.draft || !context.validation?.valid) {
      return;
    }

    setSubmitError(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const result = await activateCutoverAction({
        groupId: context.groupId,
        batchId: context.draft.batchId,
        inputHash: context.validation.inputHash,
        expectedVersion: context.draft.version,
        confirmation: CUTOVER_ACTIVATION_TOKEN,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      setSuccessMessage(
        `Cutover activated. Cash after activation: PKR ${result.data.cashAfterPkr}.`,
      );
      router.refresh();
    } catch (error: unknown) {
      console.error("Cutover activation failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Activate</h2>
      <p className="text-sm text-slate-600">
        Activation posts opening balances permanently. Type {CUTOVER_ACTIVATION_TOKEN}{" "}
        to confirm.
      </p>
      {!canActivate ? (
        <p className="text-sm text-amber-800">
          Complete reconciliation with a passing validation before activation.
        </p>
      ) : (
        <>
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
            Activate this cutover? Opening balances and history will become
            immutable. This cannot be undone.
          </p>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Confirmation</span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 font-mono"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder={CUTOVER_ACTIVATION_TOKEN}
              autoComplete="off"
            />
          </label>
          {submitError ? (
            <p className="text-sm text-red-700" role="alert">
              {submitError}
            </p>
          ) : null}
          {successMessage ? (
            <p className="text-sm text-emerald-700" role="status">
              {successMessage}
            </p>
          ) : null}
          <button
            type="button"
            disabled={
              isSubmitting || confirmation.trim() !== CUTOVER_ACTIVATION_TOKEN
            }
            onClick={() => void handleActivate()}
            className="min-h-11 rounded-xl bg-red-700 px-4 font-semibold text-white disabled:opacity-60"
          >
            {isSubmitting ? "Activating..." : "Activate cutover permanently"}
          </button>
        </>
      )}
    </section>
  );
}
