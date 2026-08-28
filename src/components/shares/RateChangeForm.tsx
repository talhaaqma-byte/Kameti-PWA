"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { schedulePositionRateAction } from "@/actions/shares";
import { pkrStringSchema } from "@/schemas/common";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import { calculateCycleObligationPkr } from "@/lib/domain/obligation";
import type { UUID } from "@/types/domain";

const rateChangeFormSchema = z
  .object({
    newDailyRatePkr: pkrStringSchema,
    effectiveCycleNo: z.number().int().min(1).max(120),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

type RateChangeFormValues = z.infer<typeof rateChangeFormSchema>;

interface RateChangeFormProps {
  groupId: UUID;
  positionId: UUID;
  positionCode: string;
  currentRatePkr: string;
  minCycleNo: number;
  maxCycleCount: number;
}

export function RateChangeForm({
  groupId,
  positionId,
  positionCode,
  currentRatePkr,
  minCycleNo,
  maxCycleCount,
}: RateChangeFormProps): ReactElement {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RateChangeFormValues>({
    resolver: zodResolver(rateChangeFormSchema),
    defaultValues: {
      newDailyRatePkr: "",
      effectiveCycleNo: minCycleNo,
      reason: "Rate change",
    },
  });

  const newRate = useWatch({ control, name: "newDailyRatePkr" });

  const onSubmit = async (values: RateChangeFormValues): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const result = await schedulePositionRateAction({
        groupId,
        positionId,
        newDailyRatePkr: values.newDailyRatePkr,
        effectiveCycleNo: values.effectiveCycleNo,
        reason: values.reason,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      reset({
        newDailyRatePkr: "",
        effectiveCycleNo: minCycleNo,
        reason: "Rate change",
      });
      setSuccessMessage(`Rate updated for ${positionCode}.`);
      router.refresh();
    } catch (error: unknown) {
      console.error("Rate change form failed.", error);
      setSubmitError("Something went wrong. Please try again.");
    }
  };

  let obligationPreview: string | null = null;
  try {
    if (newRate && pkrStringSchema.safeParse(newRate).success) {
      obligationPreview = calculateCycleObligationPkr(newRate);
    }
  } catch {
    obligationPreview = null;
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit(onSubmit)} noValidate>
      <p className="text-sm font-medium text-slate-800">
        Schedule rate change (current: PKR {currentRatePkr}/day)
      </p>

      {submitError ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {submitError}
        </p>
      ) : null}
      {successMessage ? (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          {successMessage}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            className="text-sm font-medium text-slate-800"
            htmlFor={`rate-${positionId}`}
          >
            New daily rate (PKR)
          </label>
          <input
            id={`rate-${positionId}`}
            inputMode="numeric"
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("newDailyRatePkr")}
          />
          {errors.newDailyRatePkr ? (
            <p className="mt-1 text-sm text-red-700">Enter a whole-PKR rate.</p>
          ) : null}
        </div>
        <div>
          <label
            className="text-sm font-medium text-slate-800"
            htmlFor={`effective-${positionId}`}
          >
            Effective from cycle
          </label>
          <input
            id={`effective-${positionId}`}
            type="number"
            min={minCycleNo}
            max={maxCycleCount}
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("effectiveCycleNo", { valueAsNumber: true })}
          />
        </div>
      </div>

      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor={`reason-rate-${positionId}`}
        >
          Reason
        </label>
        <input
          id={`reason-rate-${positionId}`}
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
          {...register("reason")}
        />
      </div>

      {obligationPreview ? (
        <p className="text-sm text-slate-600">
          New monthly obligation: PKR {obligationPreview} (rate × 30).
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 disabled:opacity-60"
      >
        {isSubmitting ? "Scheduling…" : "Schedule rate change"}
      </button>
    </form>
  );
}
