"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  previewContributionAction,
  recordContributionAction,
} from "@/actions/contributions";
import { OnlineWriteGate } from "@/components/guards/OnlineWriteGate";
import type { ContributionAllocation } from "@/lib/data/commands/contributions";
import { karachiToday } from "@/lib/dates/business-date";
import { translateSetupError } from "@/lib/ui/setup-error-messages";
import type { ParticipantSummaryRow } from "@/lib/data/reads/setup";
import {
  businessDateSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";
import type { BusinessDate, UUID } from "@/types/domain";
import { AllocationPreview } from "./AllocationPreview";

const contributionFormSchema = z
  .object({
    participantId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: z.string().trim().max(120).optional(),
  })
  .strict();

type ContributionFormValues = z.infer<typeof contributionFormSchema>;

interface ContributionRecorderProps {
  groupId: UUID;
  participants: ParticipantSummaryRow[];
  groupActive: boolean;
  defaultParticipantId?: UUID;
}

export function ContributionRecorder({
  groupId,
  participants,
  groupActive,
  defaultParticipantId,
}: ContributionRecorderProps): ReactElement {
  const router = useRouter();
  const tErrors = useTranslations("errors");
  const tCommon = useTranslations("common");
  const [preview, setPreview] = useState<ContributionAllocation[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [pendingValues, setPendingValues] =
    useState<ContributionFormValues | null>(null);
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const [participantId, setParticipantId] = useState<string>(
    defaultParticipantId ?? participants[0]?.id ?? "",
  );
  const [amountPkr, setAmountPkr] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ContributionFormValues>({
    resolver: zodResolver(contributionFormSchema),
    defaultValues: {
      participantId: defaultParticipantId ?? participants[0]?.id ?? "",
      amountPkr: "",
      transactionDate: karachiToday(),
      reference: "",
    },
  });

  const participantField = register("participantId");
  const amountField = register("amountPkr");

  useEffect(() => {
    if (!groupActive || !participantId || !/^[1-9]\d*$/.test(amountPkr ?? "")) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setPreviewLoading(true);
        try {
          const result = await previewContributionAction({
            groupId,
            participantId,
            amountPkr,
          });
          if (cancelled) {
            return;
          }
          if (result.ok) {
            setPreview(result.data.allocations);
          } else {
            setPreview([]);
          }
        } catch (error: unknown) {
          console.error("Contribution preview failed.", error);
          if (!cancelled) {
            setPreview([]);
          }
        } finally {
          if (!cancelled) {
            setPreviewLoading(false);
          }
        }
      })();
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [groupActive, groupId, participantId, amountPkr]);

  if (!groupActive) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          Record contribution
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Contributions unlock after cutover activation.
        </p>
      </section>
    );
  }

  if (participants.length === 0) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          Record contribution
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Add participants before recording contributions.
        </p>
      </section>
    );
  }

  const selectedName =
    participants.find((p) => p.id === (pendingValues?.participantId ?? participantId))
      ?.displayName ?? "participant";

  const onReview = (values: ContributionFormValues): void => {
    setSubmitError(null);
    setSuccessMessage(null);
    setPendingValues(values);
    setConfirmOpen(true);
  };

  const onConfirm = async (): Promise<void> => {
    if (!pendingValues) {
      return;
    }

    setSubmitError(null);
    setSuccessMessage(null);
    setIsRecording(true);

    try {
      const result = await recordContributionAction({
        groupId,
        participantId: pendingValues.participantId,
        amountPkr: pendingValues.amountPkr,
        transactionDate: pendingValues.transactionDate as BusinessDate,
        reference: pendingValues.reference?.trim()
          ? pendingValues.reference.trim()
          : null,
        notes: null,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (!result.ok) {
        setSubmitError(translateSetupError(result.error.code, tErrors));
        return;
      }

      setSuccessMessage(
        `Recorded PKR ${result.data.amountPkr}. Receipt ${result.data.contributionId.slice(0, 8)}… Cash now PKR ${result.data.cashAfterPkr}.`,
      );
      setConfirmOpen(false);
      setPendingValues(null);
      setPreview([]);
      idempotencyKeyRef.current = crypto.randomUUID();
      setAmountPkr("");
      setValue("amountPkr", "");
      reset({
        participantId: pendingValues.participantId,
        amountPkr: "",
        transactionDate: karachiToday(),
        reference: "",
      });
      router.refresh();
    } catch (error: unknown) {
      console.error("Contribution record failed.", error);
      setSubmitError(translateSetupError("INTERNAL_ERROR", tErrors));
    } finally {
      setIsRecording(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">
        Record contribution
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Amounts are allocated oldest unpaid cycle first, then proportionally.
      </p>

      <form className="mt-4 space-y-4" onSubmit={handleSubmit(onReview)}>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">Participant</span>
          <select
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...participantField}
            onChange={(event) => {
              participantField.onChange(event);
              setParticipantId(event.target.value);
              setPreview([]);
            }}
          >
            {participants.map((participant) => (
              <option key={participant.id} value={participant.id}>
                {participant.displayName} ({participant.participantNumber})
              </option>
            ))}
          </select>
          {errors.participantId ? (
            <span className="text-red-700">{errors.participantId.message}</span>
          ) : null}
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">Amount (PKR)</span>
          <input
            inputMode="numeric"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...amountField}
            onChange={(event) => {
              amountField.onChange(event);
              setAmountPkr(event.target.value);
              if (!/^[1-9]\d*$/.test(event.target.value)) {
                setPreview([]);
              }
            }}
          />
          {errors.amountPkr ? (
            <span className="text-red-700">{errors.amountPkr.message}</span>
          ) : null}
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">Received date</span>
          <input
            type="date"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("transactionDate")}
          />
          {errors.transactionDate ? (
            <span className="text-red-700">{errors.transactionDate.message}</span>
          ) : null}
        </label>

        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">
            Reference (optional)
          </span>
          <input
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("reference")}
          />
        </label>

        <AllocationPreview allocations={preview} isLoading={previewLoading} />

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
          className="min-h-12 w-full rounded-2xl bg-emerald-700 px-5 font-semibold text-white disabled:opacity-60"
        >
          Review contribution
        </button>
      </form>

      {confirmOpen && pendingValues ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-contribution-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h3
              id="confirm-contribution-title"
              className="text-lg font-semibold text-slate-950"
            >
              Confirm contribution
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Record PKR {pendingValues.amountPkr} received from {selectedName}{" "}
              on {pendingValues.transactionDate}? It will be allocated
              oldest-first and cannot be edited.
            </p>
            <div className="mt-6">
              <OnlineWriteGate>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-xl border border-slate-300 font-semibold text-slate-800"
                    onClick={() => {
                      setConfirmOpen(false);
                      setPendingValues(null);
                    }}
                    disabled={isRecording}
                  >
                    {tCommon("cancel")}
                  </button>
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-60"
                    onClick={() => void onConfirm()}
                    disabled={isRecording}
                  >
                    {isRecording ? tCommon("loading") : tCommon("confirm")}
                  </button>
                </div>
              </OnlineWriteGate>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
