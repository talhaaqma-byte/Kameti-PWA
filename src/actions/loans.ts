"use server";

import {
  createBorrowerCommand,
  issueLoanCommand,
  recordLoanRepaymentCommand,
  type BorrowerCreated,
  type LoanIssued,
  type LoanRepaymentRecorded,
} from "@/lib/data/commands/loans";
import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import {
  createBorrowerSchema,
  issueLoanSchema,
  recordLoanRepaymentSchema,
  type CreateBorrowerInput,
  type IssueLoanInput,
  type RecordLoanRepaymentInput,
} from "@/schemas/loan";
import type { ActionResult } from "@/types/actions";

export async function createBorrowerAction(
  input: CreateBorrowerInput,
): Promise<ActionResult<BorrowerCreated>> {
  const requestId = newRequestId();
  try {
    const parsed = createBorrowerSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }
    return createBorrowerCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Create borrower action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function issueLoanAction(
  input: IssueLoanInput,
): Promise<ActionResult<LoanIssued>> {
  const requestId = newRequestId();
  try {
    const parsed = issueLoanSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }
    return issueLoanCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Issue loan action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function recordLoanRepaymentAction(
  input: RecordLoanRepaymentInput,
): Promise<ActionResult<LoanRepaymentRecorded>> {
  const requestId = newRequestId();
  try {
    const parsed = recordLoanRepaymentSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }
    return recordLoanRepaymentCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Record loan repayment action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
