"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { createCutoverDraftAction } from "@/actions/cutover";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import { cutoverOverviewStepSchema } from "@/schemas/cutover";
import type { CutoverOverviewStepInput } from "@/schemas/cutover";
import type { CutoverDraft } from "@/types/cutover";
import type { BusinessDate, UUID } from "@/types/domain";
import type { CutoverStepProps } from "./types";

interface CutoverOverviewStepProps extends CutoverStepProps {
  defaultAsOfDate: BusinessDate;
}

export function CutoverOverviewStep({
  context,
  defaultAsOfDate,
  onDraftChange,
  onValidationChange,
  onRefresh,
}: CutoverOverviewStepProps): ReactElement {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CutoverOverviewStepInput>({
    resolver: zodResolver(cutoverOverviewStepSchema),
    defaultValues: {
      asOfDate: context.draft?.asOfDate ?? defaultAsOfDate,
      declaredPhysicalCashPkr: context.draft?.declaredPhysicalCashPkr ?? "0",
    },
  });

  if (context.draft) {
    return (
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">Overview</h2>
        <p className="text-sm text-slate-600">
          Cutover captures opening balances as of a fixed business date. Activation
          is one-time and immutable.
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Cutover date</dt>
            <dd className="font-semibold text-slate-950">
              {context.draft.asOfDate}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Declared physical cash (PKR)</dt>
            <dd className="font-semibold text-slate-950">
              {context.draft.declaredPhysicalCashPkr}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Draft status</dt>
            <dd className="font-semibold capitalize text-slate-950">
              {context.draft.status}
            </dd>
          </div>
        </dl>
      </section>
    );
  }

  const onSubmit = async (values: CutoverOverviewStepInput): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);
    onValidationChange(null);

    try {
      const result = await createCutoverDraftAction({
        groupId: context.groupId,
        asOfDate: values.asOfDate,
        declaredPhysicalCashPkr: values.declaredPhysicalCashPkr,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      const nextDraft: CutoverDraft = {
        batchId: result.data.batchId as UUID,
        version: result.data.version,
        status: "draft",
        asOfDate: result.data.asOfDate,
        declaredPhysicalCashPkr: result.data.declaredPhysicalCashPkr,
        inputHash: null,
      };
      onDraftChange(nextDraft);
      setSuccessMessage("Cutover draft created.");
      onRefresh();
    } catch (error: unknown) {
      console.error("Cutover draft creation failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Overview</h2>
      <p className="text-sm text-slate-600">
        Choose the cutover business date and the exact physical cash in hand.
        Dates cannot be in the future.
      </p>
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">Cutover date</span>
          <input
            type="date"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("asOfDate")}
          />
          {errors.asOfDate ? (
            <span className="text-red-700">{errors.asOfDate.message}</span>
          ) : null}
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">
            Declared physical cash (PKR)
          </span>
          <input
            inputMode="numeric"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("declaredPhysicalCashPkr")}
          />
          {errors.declaredPhysicalCashPkr ? (
            <span className="text-red-700">
              {errors.declaredPhysicalCashPkr.message}
            </span>
          ) : null}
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
          type="submit"
          disabled={isSubmitting}
          className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
        >
          {isSubmitting ? "Creating draft..." : "Create cutover draft"}
        </button>
      </form>
    </section>
  );
}
