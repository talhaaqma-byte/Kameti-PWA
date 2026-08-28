import type { BusinessDate, UUID } from "@/types/domain";

export type CutoverLineKind =
  | "participant_contribution"
  | "historical_award"
  | "historical_payout"
  | "loan_outstanding"
  | "historical_other_income"
  | "historical_other_expense";

export type CutoverBatchStatus =
  | "draft"
  | "validated"
  | "activated"
  | "cancelled";

export interface CutoverDraft {
  batchId: UUID;
  version: number;
  status: CutoverBatchStatus;
  asOfDate: BusinessDate;
  declaredPhysicalCashPkr: string;
  inputHash: string | null;
}

export interface CutoverLineRow {
  id: UUID;
  lineNo: number;
  kind: CutoverLineKind;
  participantId: UUID | null;
  amountPkr: string;
  effectiveDate: BusinessDate;
  sourceReference: string | null;
  metadata: Record<string, unknown>;
}

export interface CutoverValidationIssue {
  code: string;
  lineId?: UUID;
  field?: string;
}

export interface CutoverValidationPreview {
  contributionAllocations: number;
  awards: number;
  beneficiaries: number;
  loans: number;
  ledgerEntries: number;
}

export interface CutoverValidation {
  batchId: UUID;
  valid: boolean;
  inputHash: string;
  declaredCashPkr: string;
  computedCashPkr: string;
  differencePkr: string;
  issues: CutoverValidationIssue[];
  preview: CutoverValidationPreview;
  version?: number;
}

export interface CutoverParticipantOption {
  id: UUID;
  personId: UUID;
  participantNumber: string;
  displayName: string;
}

export interface CutoverPositionOption {
  id: UUID;
  positionCode: string;
  dailyRatePkr: string;
}

export interface CutoverCycleOption {
  id: UUID;
  cycleNo: number;
  startDate: BusinessDate;
  endDate: BusinessDate;
  status: string;
}

export type CutoverStepId =
  | "overview"
  | "people-shares"
  | "cycles-awards"
  | "contributions"
  | "payouts"
  | "loans"
  | "other-items"
  | "reconciliation"
  | "activate";

export const CUTOVER_STEP_ORDER: readonly CutoverStepId[] = [
  "overview",
  "people-shares",
  "cycles-awards",
  "contributions",
  "payouts",
  "loans",
  "other-items",
  "reconciliation",
  "activate",
] as const;

export const CUTOVER_ACTIVATION_TOKEN = "ACTIVATE";
