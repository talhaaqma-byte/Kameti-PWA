"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type ReactElement } from "react";
import {
  CUTOVER_STEP_ORDER,
  type CutoverDraft,
  type CutoverStepId,
  type CutoverValidation,
} from "@/types/cutover";
import type {
  CutoverCycleOption,
  CutoverLineRow,
  CutoverParticipantOption,
  CutoverPositionOption,
} from "@/types/cutover";
import type { BusinessDate, UUID } from "@/types/domain";
import { CutoverActivationStep } from "./CutoverActivationStep";
import { CutoverContributionsStep } from "./CutoverContributionsStep";
import { CutoverCyclesAwardsStep } from "./CutoverCyclesAwardsStep";
import { CutoverLoansStep } from "./CutoverLoansStep";
import { CutoverOtherItemsStep } from "./CutoverOtherItemsStep";
import { CutoverOverviewStep } from "./CutoverOverviewStep";
import { CutoverPayoutsStep } from "./CutoverPayoutsStep";
import { CutoverPeopleSharesStep } from "./CutoverPeopleSharesStep";
import { CutoverReconciliationStep } from "./CutoverReconciliationStep";
import { CutoverStepper } from "./CutoverStepper";
import type { CutoverWizardContext } from "./types";

interface CutoverWizardProps {
  locale: string;
  groupId: UUID;
  defaultAsOfDate: BusinessDate;
  initialDraft: CutoverDraft | null;
  initialLines: CutoverLineRow[];
  participants: CutoverParticipantOption[];
  cycles: CutoverCycleOption[];
  positions: CutoverPositionOption[];
}

export function CutoverWizard({
  locale,
  groupId,
  defaultAsOfDate,
  initialDraft,
  initialLines,
  participants,
  cycles,
  positions,
}: CutoverWizardProps): ReactElement {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<CutoverStepId>("overview");
  const [draft, setDraft] = useState<CutoverDraft | null>(initialDraft);
  const [validation, setValidation] = useState<CutoverValidation | null>(null);

  const onRefresh = useCallback((): void => {
    router.refresh();
  }, [router]);

  const context = useMemo<CutoverWizardContext>(
    () => ({
      locale,
      groupId,
      asOfDateDefault: defaultAsOfDate,
      draft,
      lines: initialLines,
      validation,
    }),
    [locale, groupId, defaultAsOfDate, draft, initialLines, validation],
  );

  const stepProps = {
    context,
    onDraftChange: setDraft,
    onValidationChange: setValidation,
    onRefresh,
  };

  const currentIndex = CUTOVER_STEP_ORDER.indexOf(currentStep);
  const canGoBack = currentIndex > 0;
  const canGoForward = currentStep !== "activate";

  const goBack = (): void => {
    if (canGoBack) {
      setCurrentStep(CUTOVER_STEP_ORDER[currentIndex - 1]);
    }
  };

  const goForward = (): void => {
    if (currentStep === "reconciliation" && validation?.valid !== true) {
      return;
    }
    if (canGoForward && currentIndex < CUTOVER_STEP_ORDER.length - 1) {
      setCurrentStep(CUTOVER_STEP_ORDER[currentIndex + 1]);
    }
  };

  return (
    <div className="space-y-6">
      <CutoverStepper currentStep={currentStep} />

      {currentStep === "overview" ? (
        <CutoverOverviewStep
          {...stepProps}
          defaultAsOfDate={defaultAsOfDate}
        />
      ) : null}
      {currentStep === "people-shares" ? (
        <CutoverPeopleSharesStep {...stepProps} participants={participants} />
      ) : null}
      {currentStep === "cycles-awards" ? (
        <CutoverCyclesAwardsStep
          {...stepProps}
          cycles={cycles}
          positions={positions}
        />
      ) : null}
      {currentStep === "contributions" ? (
        <CutoverContributionsStep
          {...stepProps}
          participants={participants}
        />
      ) : null}
      {currentStep === "payouts" ? (
        <CutoverPayoutsStep
          {...stepProps}
          cycles={cycles}
          participants={participants}
        />
      ) : null}
      {currentStep === "loans" ? (
        <CutoverLoansStep {...stepProps} participants={participants} />
      ) : null}
      {currentStep === "other-items" ? (
        <CutoverOtherItemsStep {...stepProps} />
      ) : null}
      {currentStep === "reconciliation" ? (
        <CutoverReconciliationStep {...stepProps} />
      ) : null}
      {currentStep === "activate" ? (
        <CutoverActivationStep {...stepProps} />
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={!canGoBack}
          onClick={goBack}
          className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 disabled:opacity-50"
        >
          Back
        </button>
        <button
          type="button"
          disabled={
            !canGoForward ||
            (currentStep === "overview" && !draft) ||
            (currentStep === "reconciliation" && validation?.valid !== true)
          }
          onClick={goForward}
          className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
