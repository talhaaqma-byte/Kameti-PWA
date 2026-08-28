"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { createCycleAction } from "@/actions/cycles";
import { businessDateSchema } from "@/schemas/common";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { MembershipRole } from "@/lib/auth/page-membership";
import type { UUID } from "@/types/domain";

const cycleFormSchema = z
  .object({
    startDate: businessDateSchema,
    endDate: businessDateSchema,
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

type CycleFormValues = z.infer<typeof cycleFormSchema>;

interface CycleFormProps {
  groupId: UUID;
  nextCycleNo: number;
  maxCycleCount: number;
  role: MembershipRole;
}

export function CycleForm({
  groupId,
  nextCycleNo,
  maxCycleCount,
  role,
}: CycleFormProps): ReactElement | null {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CycleFormValues>({
    resolver: zodResolver(cycleFormSchema),
    defaultValues: { startDate: "", endDate: "" },
  });

  if (role !== "admin") {
    return null;
  }

  if (nextCycleNo > maxCycleCount) {
    return (
      <p className="text-sm text-slate-600">
        All {maxCycleCount} cycles are already defined for this group.
      </p>
    );
  }

  const onSubmit = async (values: CycleFormValues): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const result = await createCycleAction({
        groupId,
        cycleNo: nextCycleNo,
        startDate: values.startDate,
        endDate: values.endDate,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      reset({ startDate: "", endDate: "" });
      setSuccessMessage(`Cycle ${nextCycleNo} created.`);
      router.refresh();
    } catch (error: unknown) {
      console.error("Cycle form submission failed.", error);
      setSubmitError("Something went wrong. Please try again.");
    }
  };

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

      <p className="text-sm text-slate-600">
        Creating cycle {nextCycleNo} of {maxCycleCount}. Dates must not overlap
        existing cycles.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium text-slate-800" htmlFor="cycle-start-date">
            Start date
          </label>
          <input
            id="cycle-start-date"
            type="date"
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            {...register("startDate")}
          />
          {errors.startDate ? (
            <p className="mt-1 text-sm text-red-700">Enter a valid start date.</p>
          ) : null}
        </div>
        <div>
          <label className="text-sm font-medium text-slate-800" htmlFor="cycle-end-date">
            End date
          </label>
          <input
            id="cycle-end-date"
            type="date"
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            {...register("endDate")}
          />
          {errors.endDate ? (
            <p className="mt-1 text-sm text-red-700">Enter a valid end date.</p>
          ) : null}
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {isSubmitting ? "Creating cycle…" : "Create cycle"}
      </button>
    </form>
  );
}