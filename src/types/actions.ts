import type { UUID } from "@/types/domain";

export type BusinessErrorCode =
  | "AUTH_FAILED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_FAILED"
  | "STALE_VERSION"
  | "INVALID_STATE"
  | "FUTURE_DATE"
  | "BEFORE_CUTOVER_DATE"
  | "CYCLE_OVERLAP"
  | "CYCLE_SEQUENCE_INVALID"
  | "PERIOD_OVERLAP"
  | "PERIOD_GAP"
  | "POSITION_ALREADY_AWARDED"
  | "CAPACITY_EXCEEDED"
  | "AWARD_RATE_MISMATCH"
  | "SNAPSHOTS_INCOMPLETE"
  | "CONTRIBUTION_EXCEEDS_EXPECTED"
  | "INSUFFICIENT_CASH"
  | "REPAYMENT_EXCEEDS_OUTSTANDING"
  | "PAYOUT_EXCEEDS_ENTITLEMENT"
  | "ALREADY_REVERSED"
  | "IMMUTABLE_FINANCIAL_RECORD"
  | "IDEMPOTENCY_KEY_REUSED"
  | "REQUEST_IN_PROGRESS"
  | "CUTOVER_MISMATCH"
  | "CUTOVER_ALREADY_ACTIVATED"
  | "INVITE_ALREADY_PENDING"
  | "INVITE_INVALID"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export interface ActionError {
  code: BusinessErrorCode;
  messageKey: string;
  field?: string;
  retryable: boolean;
}

export interface ActionSuccess<TData> {
  ok: true;
  requestId: UUID;
  replayed: boolean;
  data: TData;
}

export interface ActionFailure {
  ok: false;
  requestId: UUID;
  error: ActionError;
}

export type ActionResult<TData> = ActionSuccess<TData> | ActionFailure;

export interface MutationReceipt {
  requestId: UUID;
  replayed: boolean;
  entityIds: readonly UUID[];
}

export type QueryKey = readonly unknown[];

export interface MutationEffects {
  receipt: MutationReceipt;
  invalidate: readonly QueryKey[];
}
