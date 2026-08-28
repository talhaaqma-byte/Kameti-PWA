"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { recordPayoutAction } from "@/actions/awards";
import { OnlineWriteGate } from "@/components/guards/OnlineWriteGate";
import { calculateRemainingEntitlement } from "@/lib/domain/award-preview";
import { karachiToday } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import {
  businessDateSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";
import type { AwardBeneficiaryRow } from "@/lib/data/reads/awards";
import type { PkrNonnegativeString, UUID } from "@/types/domain";

const payoutFormSchema = z
  .object({
    awardBeneficiaryId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: z.string().trim().max(120).optional(),
  })
  .strict();

type PayoutFormValues = z.infer<typeof payoutFormSchema>;

interface PayoutFormProps {
  groupId: UUID;
  beneficiaries: AwardBeneficiaryRow[];
  currentCashPkr: string | null;
  enabled: boolean;
  defaultBeneficiaryId?: UUID;
}

export function PayoutForm({
  groupId,
  beneficiaries,
  currentCashPkr,
  enabled,
  defaultBeneficiaryId,
}: PayoutFormProps): ReactElement | null {
  const router = useRouter();
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const payable = beneficiaries.filter((row) => row.remainingPkr !== "0");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState<PayoutFormValues | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutFormSchema),
    defaultValues: {
      awardBeneficiaryId:
        defaultBeneficiaryId ?? payable[0]?.id ?? beneficiaries[0]?.id ?? "",
      amountPkr: "",
      transactionDate: karachiToday(),
      reference: "",
    },
  });

  if (!enabled || payable.length === 0) {
    return null;
  }

  const onReview = (values: PayoutFormValues): void => {
    setSubmitError(null);
    setSuccessMessage(null);
    const beneficiary = beneficiaries.find(
      (row) => row.id === values.awardBeneficiaryId,
    );
    if (!beneficiary) {
      setSubmitError("Select a beneficiary.");
      return;
    }
    if (BigInt(values.amountPkr) > BigInt(beneficiary.remainingPkr)) {
      setSubmitError(
        `Amount exceeds remaining entitlement ${formatPkr(beneficiary.remainingPkr as PkrNonnegativeString, "en")}.`,
      );
      return;
    }
    if (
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
      const result = await recordPayoutAction({
        groupId,
        awardBeneficiaryId: pending.awardBeneficiaryId,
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
        `Payout recorded. Remaining ${formatPkr(result.data.remainingEntitlementPkr as PkrNonnegativeString, "en")}. Cash now ${formatPkr(result.data.cashAfterPkr as PkrNonnegativeString, "en")}.`,
      );
      setConfirmOpen(false);
      setPending(null);
      idempotencyKeyRef.current = crypto.randomUUID();
      reset({
        awardBeneficiaryId: pending.awardBeneficiaryId,
        amountPkr: "",
        transactionDate: karachiToday(),
        reference: "",
      });
      router.refresh();
    } catch (error: unknown) {
      console.error("Record payout failed.", error);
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
          Record payout installment
        </h3>
        {currentCashPkr !== null ? (
          <p className="text-sm text-slate-600">
            Available cash:{" "}
            {formatPkr(currentCashPkr as PkrNonnegativeString, "en")}
          </p>
        ) : null}

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Beneficiary</span>
          <select
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("awardBeneficiaryId")}
          >
            {payable.map((beneficiary) => (
              <option key={beneficiary.id} value={beneficiary.id}>
                {beneficiary.displayName} · remaining{" "}
                {beneficiary.remainingPkr}
              </option>
            ))}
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
          Review payout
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
              Confirm payout
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Pay PKR {pending.amountPkr} on {pending.transactionDate}? This
              reduces pool cash and remaining entitlement.
              {currentCashPkr
                ? ` Remaining cash preview: ${calculateRemainingEntitlement(currentCashPkr, pending.amountPkr)}.`
                : ""}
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
