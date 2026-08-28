"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactElement } from "react";
import { confirmAwardAction } from "@/actions/awards";
import {
  ratesMatchFullShare,
  sumSelectedShareRates,
} from "@/lib/domain/award-preview";
import { karachiToday } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { AwardPositionOption } from "@/lib/data/reads/awards";
import type { BusinessDate, PkrNonnegativeString, UUID } from "@/types/domain";

interface WinnerConfirmFormProps {
  groupId: UUID;
  cycleId: UUID;
  cycleNo: number;
  fullShareDailyPkr: string;
  positions: AwardPositionOption[];
  enabled: boolean;
  existingAwardId: UUID | null;
  locale: string;
}

export function WinnerConfirmForm({
  groupId,
  cycleId,
  cycleNo,
  fullShareDailyPkr,
  positions,
  enabled,
  existingAwardId,
  locale,
}: WinnerConfirmFormProps): ReactElement {
  const router = useRouter();
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmedOn, setConfirmedOn] = useState(karachiToday());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const eligible = positions.filter(
    (position) => position.awardedCycleId === null && position.status !== "awarded",
  );

  const selectedRates = useMemo(
    () =>
      eligible
        .filter((position) => selected.includes(position.id))
        .map((position) => position.dailyRatePkr),
    [eligible, selected],
  );

  const rateSum = sumSelectedShareRates(selectedRates);
  const ratesMatch = ratesMatchFullShare(selectedRates, fullShareDailyPkr);

  if (existingAwardId) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          Cycle {cycleNo} winner
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Winners are already confirmed for this cycle.
        </p>
        <a
          href={`/${locale}/kameti/awards/${existingAwardId}`}
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-4 font-semibold text-white"
        >
          View award
        </a>
      </section>
    );
  }

  if (!enabled) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          Confirm winners
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Only an Admin can confirm physical winners.
        </p>
      </section>
    );
  }

  const toggle = (positionId: string): void => {
    setSelected((current) =>
      current.includes(positionId)
        ? current.filter((id) => id !== positionId)
        : [...current, positionId],
    );
  };

  const onSubmit = async (): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);

    if (selected.length === 0) {
      setSubmitError("Select at least one winning position.");
      return;
    }
    if (!ratesMatch) {
      setSubmitError(
        `Selected daily rates must sum to exactly PKR ${fullShareDailyPkr}.`,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await confirmAwardAction({
        groupId,
        cycleId,
        positionIds: selected,
        confirmedOn,
        notes: null,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (!result.ok) {
        setSubmitError(setupErrorMessage(result.error.code));
        return;
      }

      setSuccessMessage("Award confirmed.");
      idempotencyKeyRef.current = crypto.randomUUID();
      router.push(`/${locale}/kameti/awards/${result.data.awardId}`);
      router.refresh();
    } catch (error: unknown) {
      console.error("Confirm award failed.", error);
      setSubmitError(setupErrorMessage("INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">
        Confirm cycle {cycleNo} winners
      </h2>
      <p className="text-sm text-slate-600">
        Select unawarded positions whose daily rates sum exactly to one full
        share ({formatPkr(fullShareDailyPkr as PkrNonnegativeString, "en")}
        /day). Entitlement ignores arrears.
      </p>

      {eligible.length === 0 ? (
        <p className="text-sm text-slate-600">No unawarded positions available.</p>
      ) : (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-800">Positions</legend>
          {eligible.map((position) => (
            <label key={position.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(position.id)}
                onChange={() => toggle(position.id)}
              />
              {position.positionCode} (
              {formatPkr(position.dailyRatePkr as PkrNonnegativeString, "en")}
              /day)
            </label>
          ))}
        </fieldset>
      )}

      <p className={`text-sm ${ratesMatch ? "text-emerald-700" : "text-amber-800"}`}>
        Selected daily total:{" "}
        {formatPkr(rateSum as PkrNonnegativeString, "en")}
        {ratesMatch ? " (matches full share)" : " (must match full share)"}
      </p>

      <label className="block space-y-1 text-sm">
        <span className="font-medium">Confirmed on</span>
        <input
          type="date"
          className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
          value={confirmedOn}
          onChange={(event) =>
            setConfirmedOn(event.target.value as BusinessDate)
          }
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
        type="button"
        disabled={isSubmitting || selected.length === 0}
        onClick={() => void onSubmit()}
        className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {isSubmitting ? "Confirming…" : "Confirm winners"}
      </button>
    </section>
  );
}
