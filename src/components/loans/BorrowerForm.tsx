"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { createBorrowerAction } from "@/actions/loans";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { ParticipantSummaryRow } from "@/lib/data/reads/setup";
import type { UUID } from "@/types/domain";

const borrowerFormSchema = z
  .object({
    kind: z.enum(["participant", "external"]),
    participantId: z.string().optional(),
    displayName: z.string().trim().max(160).optional(),
    phoneE164: z.string().trim().optional(),
  })
  .strict();

type BorrowerFormValues = z.infer<typeof borrowerFormSchema>;

interface BorrowerFormProps {
  groupId: UUID;
  participants: ParticipantSummaryRow[];
  enabled: boolean;
}

export function BorrowerForm({
  groupId,
  participants,
  enabled,
}: BorrowerFormProps): ReactElement | null {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [kind, setKind] = useState<"participant" | "external">("participant");
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<BorrowerFormValues>({
    resolver: zodResolver(borrowerFormSchema),
    defaultValues: {
      kind: "participant",
      participantId: participants[0]?.id ?? "",
      displayName: "",
      phoneE164: "",
    },
  });

  const kindField = register("kind");

  if (!enabled) {
    return null;
  }

  const onSubmit = async (values: BorrowerFormValues): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);
    try {
      const result = await createBorrowerAction({
        groupId,
        kind: values.kind,
        participantId:
          values.kind === "participant" ? values.participantId || null : null,
        displayName:
          values.kind === "external" ? values.displayName || null : null,
        phoneE164:
          values.kind === "external" && values.phoneE164?.trim()
            ? values.phoneE164.trim()
            : null,
        notes: null,
        idempotencyKey: crypto.randomUUID(),
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      setSuccessMessage("Borrower saved.");
      reset({
        kind: "participant",
        participantId: participants[0]?.id ?? "",
        displayName: "",
        phoneE164: "",
      });
      router.refresh();
    } catch (error: unknown) {
      console.error("Create borrower failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    }
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Borrower type</span>
        <select
          className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
          {...kindField}
          onChange={(event) => {
            kindField.onChange(event);
            setKind(event.target.value as "participant" | "external");
          }}
        >
          <option value="participant">Participant</option>
          <option value="external">External</option>
        </select>
      </label>

      {kind === "participant" ? (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Participant</span>
          <select
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            {...register("participantId")}
          >
            {participants.map((participant) => (
              <option key={participant.id} value={participant.id}>
                {participant.displayName}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Name</span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              {...register("displayName")}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Phone (optional)</span>
            <input
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              placeholder="+92..."
              {...register("phoneE164")}
            />
          </label>
        </>
      )}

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
        className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {isSubmitting ? "Saving…" : "Add borrower"}
      </button>
    </form>
  );
}
