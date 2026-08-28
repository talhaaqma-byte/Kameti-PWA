import type { BusinessErrorCode } from "@/types/actions";

/** English fallbacks when next-intl is unavailable (non-UI / tests). */
const SETUP_ERROR_MESSAGES: Record<BusinessErrorCode, string> = {
  AUTH_FAILED: "Sign in failed. Check your email and password and try again.",
  VALIDATION_FAILED: "Check the form details and try again.",
  FORBIDDEN: "You do not have permission to perform this action.",
  UNAUTHENTICATED: "Your session expired. Sign in again to continue.",
  STALE_VERSION: "This record changed. Refresh and try again.",
  INVALID_STATE: "This action is not allowed in the current state.",
  CYCLE_OVERLAP: "These dates overlap another cycle.",
  CYCLE_SEQUENCE_INVALID: "Cycle dates or numbering are not valid.",
  PERIOD_OVERLAP: "These periods overlap.",
  PERIOD_GAP: "There is a gap between periods.",
  CAPACITY_EXCEEDED: "This rate exceeds remaining unawarded capacity.",
  POSITION_ALREADY_AWARDED:
    "One or more selected positions are already awarded or cannot be changed.",
  NOT_FOUND: "The requested record could not be found.",
  REQUEST_IN_PROGRESS: "This request is already processing. Try again shortly.",
  CUTOVER_MISMATCH:
    "Declared physical cash must exactly match computed ledger cash.",
  CUTOVER_ALREADY_ACTIVATED:
    "Cutover has already been activated for this group.",
  PAYOUT_EXCEEDS_ENTITLEMENT:
    "This payout exceeds the beneficiary entitlement.",
  CONTRIBUTION_EXCEEDS_EXPECTED:
    "This amount exceeds remaining unpaid obligations for the participant.",
  INSUFFICIENT_CASH:
    "There is not enough cash in the pool for this outgoing payment.",
  REPAYMENT_EXCEEDS_OUTSTANDING:
    "This repayment exceeds the loan's outstanding balance.",
  AWARD_RATE_MISMATCH:
    "Selected position daily rates must sum exactly to one full share.",
  SNAPSHOTS_INCOMPLETE:
    "Obligation snapshots are incomplete for the selected positions.",
  FUTURE_DATE: "That date cannot be in the future.",
  BEFORE_CUTOVER_DATE: "That date is before the activated cutover date.",
  ALREADY_REVERSED: "This ledger entry has already been reversed.",
  IMMUTABLE_FINANCIAL_RECORD:
    "Posted financial records cannot be edited or deleted.",
  IDEMPOTENCY_KEY_REUSED:
    "This request was already processed with different details.",
  INVITE_ALREADY_PENDING: "An invite is already pending for this email.",
  INVITE_INVALID: "This invite is invalid or expired.",
  RATE_LIMITED: "Too many requests. Please wait and try again.",
  INTERNAL_ERROR: "Something went wrong. Please try again.",
};

export type ErrorTranslator = (key: BusinessErrorCode) => string;

/**
 * Resolves a business error code to user-facing copy.
 * Prefer `translateSetupError` with `useTranslations('errors')` in client UI.
 */
export function setupErrorMessage(code: BusinessErrorCode): string {
  return SETUP_ERROR_MESSAGES[code] ?? SETUP_ERROR_MESSAGES.INTERNAL_ERROR;
}

/** Maps `errors.*` message keys via next-intl, with English fallback. */
export function translateSetupError(
  code: BusinessErrorCode,
  t: ErrorTranslator,
): string {
  try {
    const translated = t(code);
    if (translated && translated !== code) {
      return translated;
    }
  } catch (error: unknown) {
    console.error("Error translation failed; using English fallback.", error);
  }
  return setupErrorMessage(code);
}
