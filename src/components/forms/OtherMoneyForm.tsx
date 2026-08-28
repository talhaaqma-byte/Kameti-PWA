"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { recordOtherMoneyAction } from "@/actions/other-money";
import { OnlineWriteGate } from "@/components/guards/OnlineWriteGate";
import { karachiToday } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import {
  businessDateSchema,
  pkrStringSchema,
} from "@/schemas/common";
import type { PkrNonnegativeString, UUID } from "@/types/domain";

const otherMoneyFormSchema = z
  .object({
    kind: z.enum(["income", "expense"]),
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reason: z.string().trim().min(1).max(500),
    reference: z.string().trim().max(120).optional(),
  })
  .strict();

type OtherMoneyFormValues = z.infer<typeof otherMoneyFormSchema>;

interface OtherMoneyFormProps {
  groupId: UUID;
  currentCashPkr: string | null;
  enabled: boolean;
}

export function OtherMoneyForm({
  groupId,
  currentCashPkr,
  enabled,
}: OtherMoneyFormProps): ReactElement | null {
  const router = useRouter();
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState<OtherMoneyFormValues | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<OtherMoneyFormValues>({
    resolver: zodResolver(otherMoneyFormSchema),
    defaultValues: {
      kind: "income",
      amountPkr: "",
      transactionDate: karachiToday(),
      reason: "",
      reference: "",
    },
  });

  if (!enabled) {
    return null;
  }

  const onReview = (values: OtherMoneyFormValues): void => {
    setSubmitError(null);
    setSuccessMessage(null);
    if (
      values.kind === "expense" &&
      currentCashPkr !== null &&
      BigInt(values.amountPkr) > BigInt(currentCashPkr)
    ) {
      setSubmitError(
        `Not enough cash. Available ${formatPkr(currentCashPkr as PkrNonnegativeString, "en")}.`,
      );
      return;
    }
    setPending(values);
    setConfirmOpen(true);
  };

  const onConfirm = async (): Promise<void> => {
    if (!pending) {
      return;
    }
    setIsRecording(true);
    setSubmitError(null);
    try {
      const result = await recordOtherMoneyAction({
        groupId,
        kind: pending.kind,
        amountPkr: pending.amountPkr,
        transactionDate: pending.transactionDate,
        reason: pending.reason,
        reference: pending.reference?.trim()
          ? pending.reference.trim()
          : null,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      setSuccessMessage(
        `Recorded. Cash now ${formatPkr(result.data.cashAfterPkr as PkrNonnegativeString, "en")}.`,
      );
      setConfirmOpen(false);
      setPending(null);
      idempotencyKeyRef.current = crypto.randomUUID();
      reset({
        kind: pending.kind,
        amountPkr: "",
        transactionDate: karachiToday(),
        reason: "",
        reference: "",
      });
      router.refresh();
    } catch (error: unknown) {
      console.error("Record other money failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsRecording(false);
    }
  };

  return (
    <>
      <form
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6"
        onSubmit={handleSubmit(onReview)}
      >
        <h3 className="text-base font-semibold text-slate-950">
          Record other money
        </h3>
        {currentCashPkr !== null ? (
          <p className="text-sm text-slate-600">
            Available cash:{" "}
            {formatPkr(currentCashPkr as PkrNonnegativeString, "en")}
          </p>
        ) : null}

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Kind</span>
          <select
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("kind")}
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
            {...register("amountPkr")}
          />
          {errors.amountPkr ? (
            <span className="text-red-700">{errors.amountPkr.message}</span>
          ) : null}
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Date</span>
          <input
            type="date"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("transactionDate")}
          />
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Reason</span>
          <textarea
            className="min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2"
            {...register("reason")}
          />
          {errors.reason ? (
            <span className="text-red-700">{errors.reason.message}</span>
          ) : null}
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Reference (optional)</span>
          <input
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("reference")}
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
          type="submit"
          className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white"
        >
          Review
        </button>
      </form>

      {confirmOpen && pending ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-950">
              Confirm other {pending.kind}
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Record PKR {pending.amountPkr} as other {pending.kind} on{" "}
              {pending.transactionDate}? This posts to the ledger and cannot be
              edited.
            </p>
            <div className="mt-6">
              <OnlineWriteGate>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-xl border border-slate-300 font-semibold"
                    disabled={isRecording}
                    onClick={() => {
                      setConfirmOpen(false);
                      setPending(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-60"
                    disabled={isRecording}
                    onClick={() => void onConfirm()}
                  >
                    {isRecording ? "Recording…" : "Confirm"}
                  </button>
                </div>
              </OnlineWriteGate>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
