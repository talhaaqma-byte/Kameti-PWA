"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { addSharePositionAction } from "@/actions/shares";
import { pkrStringSchema } from "@/schemas/common";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { MembershipRole } from "@/lib/auth/page-membership";
import { calculateCycleObligationPkr } from "@/lib/domain/obligation";
import type { UUID } from "@/types/domain";

const shareFormSchema = z
  .object({
    positionCode: z.string().trim().min(1).max(40),
    dailyRatePkr: pkrStringSchema,
    startsCycleNo: z.number().int().min(1).max(120),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

type ShareFormValues = z.infer<typeof shareFormSchema>;

interface SharePositionFormProps {
  groupId: UUID;
  participantId: UUID;
  enrolledFromCycleNo: number;
  maxCycleCount: number;
  role: MembershipRole;
}

export function SharePositionForm({
  groupId,
  participantId,
  enrolledFromCycleNo,
  maxCycleCount,
  role,
}: SharePositionFormProps): ReactElement | null {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ShareFormValues>({
    resolver: zodResolver(shareFormSchema),
    defaultValues: {
      positionCode: "",
      dailyRatePkr: "",
      startsCycleNo: enrolledFromCycleNo,
      reason: "New share position",
    },
  });

  const dailyRate = useWatch({ control, name: "dailyRatePkr" });

  if (role !== "admin") {
    return null;
  }

  const onSubmit = async (values: ShareFormValues): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const result = await addSharePositionAction({
        groupId,
        participantId,
        positionCode: values.positionCode,
        dailyRatePkr: values.dailyRatePkr,
        startsCycleNo: values.startsCycleNo,
        reason: values.reason,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      reset({
        positionCode: "",
        dailyRatePkr: "",
        startsCycleNo: enrolledFromCycleNo,
        reason: "New share position",
      });
      setSuccessMessage("Share position added.");
      router.refresh();
    } catch (error: unknown) {
      console.error("Share position form failed.", error);
      setSubmitError("Something went wrong. Please try again.");
    }
  };

  let obligationPreview: string | null = null;
  try {
    if (dailyRate && pkrStringSchema.safeParse(dailyRate).success) {
      obligationPreview = calculateCycleObligationPkr(dailyRate);
    }
  } catch {
    obligationPreview = null;
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium text-slate-800" htmlFor="position-code">
            Position code
          </label>
          <input
            id="position-code"
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("positionCode")}
          />
          {errors.positionCode ? (
            <p className="mt-1 text-sm text-red-700">Enter a position code.</p>
          ) : null}
        </div>
        <div>
          <label className="text-sm font-medium text-slate-800" htmlFor="daily-rate">
            Daily rate (PKR)
          </label>
          <input
            id="daily-rate"
            inputMode="numeric"
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("dailyRatePkr")}
          />
          {errors.dailyRatePkr ? (
            <p className="mt-1 text-sm text-red-700">Enter a whole-PKR daily rate.</p>
          ) : null}
        </div>
      </div>

      <div>
        <label className="text-sm font-medium text-slate-800" htmlFor="starts-cycle">
          Starts cycle
        </label>
        <input
          id="starts-cycle"
          type="number"
          min={enrolledFromCycleNo}
          max={maxCycleCount}
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
          {...register("startsCycleNo", { valueAsNumber: true })}
        />
      </div>

      <div>
        <label className="text-sm font-medium text-slate-800" htmlFor="share-reason">
          Reason
        </label>
        <textarea
          id="share-reason"
          rows={2}
          className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2"
          {...register("reason")}
        />
      </div>

      {obligationPreview ? (
        <p className="text-sm text-slate-600">
          Monthly obligation per cycle: PKR {obligationPreview} (rate × 30).
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {isSubmitting ? "Adding position…" : "Add share position"}
      </button>
    </form>
  );
}
