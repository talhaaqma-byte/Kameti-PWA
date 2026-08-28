"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { issueLoanAction } from "@/actions/loans";
import { OnlineWriteGate } from "@/components/guards/OnlineWriteGate";
import { karachiToday } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import {
  businessDateSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";
import type { BorrowerRow } from "@/lib/data/reads/loans";
import type { PkrNonnegativeString, UUID } from "@/types/domain";

const issueLoanFormSchema = z
  .object({
    borrowerId: uuidSchema,
    loanNumber: z.string().trim().min(1).max(40),
    principalPkr: pkrStringSchema,
    disbursedOn: businessDateSchema,
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

type IssueLoanFormValues = z.infer<typeof issueLoanFormSchema>;

interface IssueLoanFormProps {
  groupId: UUID;
  borrowers: BorrowerRow[];
  currentCashPkr: string | null;
  enabled: boolean;
}

export function IssueLoanForm({
  groupId,
  borrowers,
  currentCashPkr,
  enabled,
}: IssueLoanFormProps): ReactElement | null {
  const router = useRouter();
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState<IssueLoanFormValues | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<IssueLoanFormValues>({
    resolver: zodResolver(issueLoanFormSchema),
    defaultValues: {
      borrowerId: borrowers[0]?.id ?? "",
      loanNumber: "",
      principalPkr: "",
      disbursedOn: karachiToday(),
      notes: "",
    },
  });

  if (!enabled) {
    return null;
  }

  if (borrowers.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        Add a borrower before issuing a loan.
      </p>
    );
  }

  const onReview = (values: IssueLoanFormValues): void => {
    setSubmitError(null);
    setSuccessMessage(null);
    if (
      currentCashPkr !== null &&
      BigInt(values.principalPkr) > BigInt(currentCashPkr)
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
      const result = await issueLoanAction({
        groupId,
        borrowerId: pending.borrowerId,
        loanNumber: pending.loanNumber,
        principalPkr: pending.principalPkr,
        disbursedOn: pending.disbursedOn,
        notes: pending.notes?.trim() ? pending.notes.trim() : null,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      setSuccessMessage(
        `Loan issued. Cash now ${formatPkr(result.data.cashAfterPkr as PkrNonnegativeString, "en")}.`,
      );
      setConfirmOpen(false);
      setPending(null);
      idempotencyKeyRef.current = crypto.randomUUID();
      reset({
        borrowerId: borrowers[0]?.id ?? "",
        loanNumber: "",
        principalPkr: "",
        disbursedOn: karachiToday(),
        notes: "",
      });
      router.refresh();
    } catch (error: unknown) {
      console.error("Issue loan failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsRecording(false);
    }
  };

  return (
    <>
      <form className="space-y-4" onSubmit={handleSubmit(onReview)}>
        {currentCashPkr !== null ? (
          <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700">
            Available cash:{" "}
            {formatPkr(currentCashPkr as PkrNonnegativeString, "en")}
          </p>
        ) : null}

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Borrower</span>
          <select
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("borrowerId")}
          >
            {borrowers.map((borrower) => (
              <option key={borrower.id} value={borrower.id}>
                {borrower.displayName} ({borrower.kind})
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Loan number</span>
          <input
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("loanNumber")}
          />
          {errors.loanNumber ? (
            <span className="text-red-700">{errors.loanNumber.message}</span>
          ) : null}
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Principal (PKR)</span>
          <input
            inputMode="numeric"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("principalPkr")}
          />
          {errors.principalPkr ? (
            <span className="text-red-700">{errors.principalPkr.message}</span>
          ) : null}
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Disbursed on</span>
          <input
            type="date"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("disbursedOn")}
          />
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Notes (optional)</span>
          <textarea
            className="min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2"
            {...register("notes")}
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
          Review loan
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
              Confirm loan issue
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Issue PKR {pending.principalPkr} as loan {pending.loanNumber}? This
              reduces pool cash and cannot be edited.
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
                    {isRecording ? "Issuing…" : "Confirm"}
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
