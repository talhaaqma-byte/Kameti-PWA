"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { recordLoanRepaymentAction } from "@/actions/loans";
import { validateRepaymentPreview } from "@/lib/domain/loan";
import { karachiToday } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import { businessDateSchema, pkrStringSchema } from "@/schemas/common";
import type { LoanDetail } from "@/lib/data/reads/loans";
import type { PkrNonnegativeString, UUID } from "@/types/domain";

const repaymentFormSchema = z
  .object({
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: z.string().trim().max(120).optional(),
  })
  .strict();

type RepaymentFormValues = z.infer<typeof repaymentFormSchema>;

interface RepaymentFormProps {
  groupId: UUID;
  loan: LoanDetail;
  enabled: boolean;
}

export function RepaymentForm({
  groupId,
  loan,
  enabled,
}: RepaymentFormProps): ReactElement | null {
  const router = useRouter();
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState<RepaymentFormValues | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RepaymentFormValues>({
    resolver: zodResolver(repaymentFormSchema),
    defaultValues: {
      amountPkr: "",
      transactionDate: karachiToday(),
      reference: "",
    },
  });

  if (!enabled || loan.status === "repaid" || loan.outstandingPkr === "0") {
    return null;
  }

  const onReview = (values: RepaymentFormValues): void => {
    setSubmitError(null);
    setSuccessMessage(null);
    const preview = validateRepaymentPreview(
      values.amountPkr,
      loan.outstandingPkr,
    );
    if (!preview.ok) {
      setSubmitError(
        `Amount exceeds outstanding ${formatPkr(loan.outstandingPkr as PkrNonnegativeString, "en")}.`,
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
      const result = await recordLoanRepaymentAction({
        groupId,
        loanId: loan.id,
        amountPkr: pending.amountPkr,
        transactionDate: pending.transactionDate,
        reference: pending.reference?.trim() ? pending.reference.trim() : null,
        notes: null,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      setSuccessMessage(
        `Repayment recorded. Outstanding now ${formatPkr(result.data.outstandingAfterPkr as PkrNonnegativeString, "en")}.`,
      );
      setConfirmOpen(false);
      setPending(null);
      idempotencyKeyRef.current = crypto.randomUUID();
      reset({
        amountPkr: "",
        transactionDate: karachiToday(),
        reference: "",
      });
      router.refresh();
    } catch (error: unknown) {
      console.error("Loan repayment failed.", error);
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
          Record repayment
        </h3>
        <p className="text-sm text-slate-600">
          Outstanding:{" "}
          {formatPkr(loan.outstandingPkr as PkrNonnegativeString, "en")}
        </p>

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
          Review repayment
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
              Confirm repayment
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Record PKR {pending.amountPkr} repayment on{" "}
              {pending.transactionDate}? This cannot be edited.
            </p>
            <div className="mt-6 flex gap-3">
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
          </div>
        </div>
      ) : null}
    </>
  );
}
