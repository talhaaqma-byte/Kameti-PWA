import type { BusinessErrorCode } from "@/types/actions";

export type AppErrorCode =
  | BusinessErrorCode
  | "NETWORK_ERROR"
  | "UNKNOWN_OUTCOME";

export interface AppError {
  code: AppErrorCode;
  messageKey: string;
  field?: string;
  retryable: boolean;
}

const BUSINESS_ERROR_CODES: ReadonlySet<string> = new Set([
  "AUTH_FAILED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION_FAILED",
  "STALE_VERSION",
  "INVALID_STATE",
  "FUTURE_DATE",
  "BEFORE_CUTOVER_DATE",
  "CYCLE_OVERLAP",
  "CYCLE_SEQUENCE_INVALID",
  "PERIOD_OVERLAP",
  "PERIOD_GAP",
  "POSITION_ALREADY_AWARDED",
  "CAPACITY_EXCEEDED",
  "AWARD_RATE_MISMATCH",
  "SNAPSHOTS_INCOMPLETE",
  "CONTRIBUTION_EXCEEDS_EXPECTED",
  "INSUFFICIENT_CASH",
  "REPAYMENT_EXCEEDS_OUTSTANDING",
  "PAYOUT_EXCEEDS_ENTITLEMENT",
  "ALREADY_REVERSED",
  "IMMUTABLE_FINANCIAL_RECORD",
  "IDEMPOTENCY_KEY_REUSED",
  "REQUEST_IN_PROGRESS",
  "CUTOVER_MISMATCH",
  "CUTOVER_ALREADY_ACTIVATED",
  "INVITE_ALREADY_PENDING",
  "INVITE_INVALID",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
]);

const RETRYABLE_CODES: ReadonlySet<AppErrorCode> = new Set([
  "STALE_VERSION",
  "INSUFFICIENT_CASH",
  "REQUEST_IN_PROGRESS",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "NETWORK_ERROR",
  "UNKNOWN_OUTCOME",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBusinessErrorCode(value: unknown): value is BusinessErrorCode {
  return typeof value === "string" && BUSINESS_ERROR_CODES.has(value);
}

export function toSafeMessageKey(code: AppErrorCode): string {
  return `errors.${code.toLowerCase()}`;
}

export function mapServerError(error: unknown): AppError {
  if (error instanceof TypeError && error.message === "Failed to fetch") {
    return {
      code: "NETWORK_ERROR",
      messageKey: toSafeMessageKey("NETWORK_ERROR"),
      retryable: true,
    };
  }

  if (isRecord(error) && isBusinessErrorCode(error.code)) {
    const field = typeof error.field === "string" ? error.field : undefined;
    return {
      code: error.code,
      messageKey: toSafeMessageKey(error.code),
      ...(field ? { field } : {}),
      retryable: RETRYABLE_CODES.has(error.code),
    };
  }

  return {
    code: "INTERNAL_ERROR",
    messageKey: toSafeMessageKey("INTERNAL_ERROR"),
    retryable: true,
  };
}

export function isUnknownOutcome(error: AppError): boolean {
  return error.code === "UNKNOWN_OUTCOME";
}
