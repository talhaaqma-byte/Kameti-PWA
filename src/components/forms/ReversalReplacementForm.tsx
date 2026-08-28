"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactElement } from "react";
import { reverseFinancialEntryAction } from "@/actions/ledger";
import { OnlineWriteGate } from "@/components/guards/OnlineWriteGate";
import { karachiToday } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { LedgerEntryDetail } from "@/lib/data/reads/ledger";
import type { LedgerKind } from "@/schemas/ledger";
import type { PkrNonnegativeString, UUID } from "@/types/domain";

interface NamedOption {
  id: UUID;
  label: string;
}

interface ReversalReplacementFormProps {
  groupId: UUID;
  entry: LedgerEntryDetail;
  participants?: NamedOption[];
  borrowers?: NamedOption[];
  loans?: NamedOption[];
  beneficiaries?: NamedOption[];
  enabled: boolean;
}

function replacementTypeForKind(
  kind: LedgerKind,
):
  | "contribution"
  | "loanDisbursement"
  | "loanRepayment"
  | "payout"
  | "otherMoney"
  | null {
  switch (kind) {
    case "contribution":
      return "contribution";
    case "loan_disbursement":
      return "loanDisbursement";
    case "loan_repayment":
      return "loanRepayment";
    case "award_payout":
      return "payout";
    case "other_income":
    case "other_expense":
      return "otherMoney";
    default:
      return null;
  }
}

export function ReversalReplacementForm({
  groupId,
  entry,
  participants = [],
  borrowers = [],
  loans = [],
  beneficiaries = [],
  enabled,
}: ReversalReplacementFormProps): ReactElement | null {
  const router = useRouter();
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const replacementKeyRef = useRef(crypto.randomUUID());
  const [reason, setReason] = useState("");
  const [reversalDate, setReversalDate] = useState(karachiToday() as string);
  const [alsoReplace, setAlsoReplace] = useState(false);
  const [amountPkr, setAmountPkr] = useState(entry.amountPkr);
  const [transactionDate, setTransactionDate] = useState(
    entry.transactionDate as string,
  );
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [participantId, setParticipantId] = useState(
    (participants[0]?.id as string | undefined) ?? "",
  );
  const [borrowerId, setBorrowerId] = useState(
    (borrowers[0]?.id as string | undefined) ?? "",
  );
  const [loanNumber, setLoanNumber] = useState("");
  const [loanId, setLoanId] = useState(
    (entry.loanId as string | null | undefined) ??
      (loans[0]?.id as string | undefined) ??
      "",
  );
  const [beneficiaryId, setBeneficiaryId] = useState(
    (beneficiaries[0]?.id as string | undefined) ?? "",
  );
  const [otherKind, setOtherKind] = useState<"income" | "expense">(
    entry.kind === "other_expense" ? "expense" : "income",
  );
  const [otherReason, setOtherReason] = useState(entry.description);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  const replacementType = replacementTypeForKind(entry.kind);

  if (!enabled || !entry.canReverse) {
    return null;
  }

  const onReview = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setSubmitError(null);
    setSuccessMessage(null);
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 1 || trimmedReason.length > 500) {
      setSubmitError("Reason must be 1–500 characters.");
      return;
    }
    if (alsoReplace && !replacementType) {
      setSubmitError("This entry type cannot be replaced.");
      return;
    }
    if (alsoReplace && replacementType === "contribution" && !participantId) {
      setSubmitError("Select a participant for the replacement.");
      return;
    }
    if (alsoReplace && replacementType === "loanDisbursement") {
      if (!borrowerId || !loanNumber.trim()) {
        setSubmitError("Borrower and loan number are required.");
        return;
      }
    }
    if (alsoReplace && replacementType === "loanRepayment" && !loanId) {
      setSubmitError("Select a loan for the replacement.");
      return;
    }
    if (alsoReplace && replacementType === "payout" && !beneficiaryId) {
      setSubmitError("Select a beneficiary for the replacement.");
      return;
    }
    if (
      alsoReplace &&
      replacementType === "otherMoney" &&
      otherReason.trim().length < 1
    ) {
      setSubmitError("Replacement reason is required.");
      return;
    }
    if (alsoReplace && !/^[1-9]\d*$/.test(amountPkr.trim())) {
      setSubmitError("Replacement amount must be a positive whole-PKR value.");
      return;
    }
    setConfirmOpen(true);
  };

  const buildReplacement = ():
    | {
        type: "contribution";
        participantId: string;
        amountPkr: string;
        transactionDate: string;
        reference: string | null;
        notes: string | null;
        idempotencyKey: string;
      }
    | {
        type: "loanDisbursement";
        borrowerId: string;
        loanNumber: string;
        principalPkr: string;
        disbursedOn: string;
        notes: string | null;
        idempotencyKey: string;
      }
    | {
        type: "loanRepayment";
        loanId: string;
        amountPkr: string;
        transactionDate: string;
        reference: string | null;
        notes: string | null;
        idempotencyKey: string;
      }
    | {
        type: "payout";
        awardBeneficiaryId: string;
        amountPkr: string;
        transactionDate: string;
        reference: string | null;
        notes: string | null;
        idempotencyKey: string;
      }
    | {
        type: "otherMoney";
        kind: "income" | "expense";
        amountPkr: string;
        transactionDate: string;
        reason: string;
        reference: string | null;
        idempotencyKey: string;
      }
    | null => {
    if (!alsoReplace || !replacementType) {
      return null;
    }
    const ref = reference.trim() ? reference.trim() : null;
    const note = notes.trim() ? notes.trim() : null;
    const key = replacementKeyRef.current;

    switch (replacementType) {
      case "contribution":
        return {
          type: "contribution",
          participantId,
          amountPkr: amountPkr.trim(),
          transactionDate,
          reference: ref,
          notes: note,
          idempotencyKey: key,
        };
      case "loanDisbursement":
        return {
          type: "loanDisbursement",
          borrowerId,
          loanNumber: loanNumber.trim(),
          principalPkr: amountPkr.trim(),
          disbursedOn: transactionDate,
          notes: note,
          idempotencyKey: key,
        };
      case "loanRepayment":
        return {
          type: "loanRepayment",
          loanId,
          amountPkr: amountPkr.trim(),
          transactionDate,
          reference: ref,
          notes: note,
          idempotencyKey: key,
        };
      case "payout":
        return {
          type: "payout",
          awardBeneficiaryId: beneficiaryId,
          amountPkr: amountPkr.trim(),
          transactionDate,
          reference: ref,
          notes: note,
          idempotencyKey: key,
        };
      case "otherMoney":
        return {
          type: "otherMoney",
          kind: otherKind,
          amountPkr: amountPkr.trim(),
          transactionDate,
          reason: otherReason.trim(),
          reference: ref,
          idempotencyKey: key,
        };
    }
  };

  const onConfirm = async (): Promise<void> => {
    setIsRecording(true);
    setSubmitError(null);
    try {
      const result = await reverseFinancialEntryAction({
        groupId,
        originalLedgerEntryId: entry.entryId,
        reversalDate,
        reason: reason.trim(),
        replacement: buildReplacement(),
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      setSuccessMessage(
        `Reversed. Cash now ${formatPkr(result.data.cashAfterPkr as PkrNonnegativeString, "en")}.`,
      );
      setConfirmOpen(false);
      idempotencyKeyRef.current = crypto.randomUUID();
      replacementKeyRef.current = crypto.randomUUID();
      router.refresh();
    } catch (error: unknown) {
      console.error("Reverse financial entry failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsRecording(false);
    }
  };

  return (
    <>
      <form
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6"
        onSubmit={onReview}
      >
        <h3 className="text-base font-semibold text-slate-950">
          Reverse this entry
        </h3>
        <p className="text-sm text-slate-600">
          The original stays visible. A matching opposite ledger entry is posted.
          Optionally record a replacement in the same transaction.
        </p>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Reversal date</span>
          <input
            type="date"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            value={reversalDate}
            onChange={(event) => setReversalDate(event.target.value)}
            required
          />
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Reason</span>
          <textarea
            className="min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            required
          />
        </label>

        {replacementType ? (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-4 rounded border-slate-300"
              checked={alsoReplace}
              onChange={(event) => setAlsoReplace(event.target.checked)}
            />
            <span className="font-medium">Also record a replacement</span>
          </label>
        ) : null}

        {alsoReplace && replacementType ? (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            {replacementType === "contribution" ? (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Participant</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={participantId}
                  onChange={(event) => setParticipantId(event.target.value)}
                >
                  {participants.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {replacementType === "loanDisbursement" ? (
              <>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Borrower</span>
                  <select
                    className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                    value={borrowerId}
                    onChange={(event) => setBorrowerId(event.target.value)}
                  >
                    {borrowers.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Loan number</span>
                  <input
                    className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                    value={loanNumber}
                    onChange={(event) => setLoanNumber(event.target.value)}
                  />
                </label>
              </>
            ) : null}

            {replacementType === "loanRepayment" ? (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Loan</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={loanId}
                  onChange={(event) => setLoanId(event.target.value)}
                >
                  {loans.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {replacementType === "payout" ? (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Beneficiary</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={beneficiaryId}
                  onChange={(event) => setBeneficiaryId(event.target.value)}
                >
                  {beneficiaries.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {replacementType === "otherMoney" ? (
              <>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Kind</span>
                  <select
                    className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                    value={otherKind}
                    onChange={(event) =>
                      setOtherKind(event.target.value as "income" | "expense")
                    }
                  >
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Reason</span>
                  <textarea
                    className="min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2"
                    value={otherReason}
                    onChange={(event) => setOtherReason(event.target.value)}
                  />
                </label>
              </>
            ) : null}

            <label className="block space-y-1 text-sm">
              <span className="font-medium">
                {replacementType === "loanDisbursement"
                  ? "Principal (PKR)"
                  : "Amount (PKR)"}
              </span>
              <input
                inputMode="numeric"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                value={amountPkr}
                onChange={(event) => setAmountPkr(event.target.value)}
              />
            </label>

            <label className="block space-y-1 text-sm">
              <span className="font-medium">
                {replacementType === "loanDisbursement"
                  ? "Disbursed on"
                  : "Date"}
              </span>
              <input
                type="date"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                value={transactionDate}
                onChange={(event) => setTransactionDate(event.target.value)}
              />
            </label>

            {replacementType !== "loanDisbursement" ? (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Reference (optional)</span>
                <input
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                />
              </label>
            ) : null}

            {replacementType !== "otherMoney" ? (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Notes (optional)</span>
                <textarea
                  className="min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
            ) : null}
          </div>
        ) : null}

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
          Review reversal
        </button>
      </form>

      {confirmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-950">
              Confirm reversal
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Reverse this posted transaction
              {alsoReplace ? " and record the replacement" : ""}? The original
              and reversal remain permanently visible.
            </p>
            <div className="mt-6">
              <OnlineWriteGate>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-xl border border-slate-300 font-semibold"
                    disabled={isRecording}
                    onClick={() => setConfirmOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-60"
                    disabled={isRecording}
                    onClick={() => void onConfirm()}
                  >
                    {isRecording ? "Reversing…" : "Confirm"}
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
