import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import type { ActionFailure, BusinessErrorCode } from "@/types/actions";
import type { UUID } from "@/types/domain";

const KNOWN_RPC_CODES: readonly BusinessErrorCode[] = [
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
] as const;

const RETRYABLE_RPC_CODES: ReadonlySet<BusinessErrorCode> = new Set([
  "STALE_VERSION",
  "INSUFFICIENT_CASH",
  "REQUEST_IN_PROGRESS",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
]);

function isBusinessErrorCode(value: string): value is BusinessErrorCode {
  return (KNOWN_RPC_CODES as readonly string[]).includes(value);
}

export function extractRpcErrorCode(message: string): BusinessErrorCode | null {
  const matched = KNOWN_RPC_CODES.find((code) => message.includes(code));
  return matched ?? null;
}

export function mapRpcErrorToActionFailure(
  requestId: UUID,
  message: string,
): ActionFailure {
  const code = extractRpcErrorCode(message);
  if (!code) {
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }

  return createActionFailure(
    requestId,
    code,
    undefined,
    RETRYABLE_RPC_CODES.has(code),
  );
}

export function createMappedRequestId(): UUID {
  return newRequestId();
}

export function isKnownBusinessErrorCode(
  value: unknown,
): value is BusinessErrorCode {
  return typeof value === "string" && isBusinessErrorCode(value);
}
