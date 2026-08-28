"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { transferSharePositionAction } from "@/actions/shares";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { ParticipantSummaryRow } from "@/lib/data/reads/setup";
import type { UUID } from "@/types/domain";

const transferFormSchema = z
  .object({
    toParticipantId: z.string().uuid(),
    effectiveCycleNo: z.number().int().min(1).max(120),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

type TransferFormValues = z.infer<typeof transferFormSchema>;

interface TransferOwnershipFormProps {
  groupId: UUID;
  positionId: UUID;
  positionCode: string;
  candidates: ParticipantSummaryRow[];
  minCycleNo: number;
  maxCycleCount: number;
}

export function TransferOwnershipForm({
  groupId,
  positionId,
  positionCode,
  candidates,
  minCycleNo,
  maxCycleCount,
}: TransferOwnershipFormProps): ReactElement {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TransferFormValues>({
    resolver: zodResolver(transferFormSchema),
    defaultValues: {
      toParticipantId: candidates[0]?.id ?? "",
      effectiveCycleNo: minCycleNo,
      reason: "Ownership transfer",
    },
  });

  const onSubmit = async (values: TransferFormValues): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);

    const candidate = candidates.find((c) => c.id === values.toParticipantId);
    const confirmMessage = candidate
      ? `Transfer ${positionCode} to ${candidate.displayName} from cycle ${values.effectiveCycleNo}?`
      : `Transfer ${positionCode} from cycle ${values.effectiveCycleNo}?`;

    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      const result = await transferSharePositionAction({
        groupId,
        positionId,
        toParticipantId: values.toParticipantId as UUID,
        effectiveCycleNo: values.effectiveCycleNo,
        reason: values.reason,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      reset({
        toParticipantId: candidates[0]?.id ?? "",
        effectiveCycleNo: minCycleNo,
        reason: "Ownership transfer",
      });
      setSuccessMessage(`Ownership transfer scheduled for ${positionCode}.`);
      router.refresh();
    } catch (error: unknown) {
      console.error("Transfer ownership form failed.", error);
      setSubmitError("Something went wrong. Please try again.");
    }
  };

  return (
    <form className="space-y-3" onSubmit={handleSubmit(onSubmit)} noValidate>
      <p className="text-sm font-medium text-slate-800">Transfer ownership</p>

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
            htmlFor={`transfer-to-${positionId}`}
          >
            New owner
          </label>
          <select
            id={`transfer-to-${positionId}`}
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("toParticipantId")}
          >
            {candidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.displayName} ({candidate.participantNumber})
              </option>
            ))}
          </select>
          {errors.toParticipantId ? (
            <p className="mt-1 text-sm text-red-700">Select a participant.</p>
          ) : null}
        </div>
        <div>
          <label
            className="text-sm font-medium text-slate-800"
            htmlFor={`transfer-cycle-${positionId}`}
          >
            Effective from cycle
          </label>
          <input
            id={`transfer-cycle-${positionId}`}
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
          htmlFor={`reason-transfer-${positionId}`}
        >
          Reason
        </label>
        <input
          id={`reason-transfer-${positionId}`}
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"
          {...register("reason")}
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-800 disabled:opacity-60"
      >
        {isSubmitting ? "Transferring…" : "Transfer ownership"}
      </button>
    </form>
  );
}
