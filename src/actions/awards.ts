"use server";

import {
  confirmAwardCommand,
  recordPayoutCommand,
  type AwardConfirmed,
  type PayoutRecorded,
} from "@/lib/data/commands/awards";
import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import {
  confirmAwardSchema,
  recordPayoutSchema,
  type ConfirmAwardInput,
  type RecordPayoutInput,
} from "@/schemas/award";
import type { ActionResult } from "@/types/actions";

export async function confirmAwardAction(
  input: ConfirmAwardInput,
): Promise<ActionResult<AwardConfirmed>> {
  const requestId = newRequestId();
  try {
    const parsed = confirmAwardSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }
    return confirmAwardCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Confirm award action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function recordPayoutAction(
  input: RecordPayoutInput,
): Promise<ActionResult<PayoutRecorded>> {
  const requestId = newRequestId();
  try {
    const parsed = recordPayoutSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }
    return recordPayoutCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Record payout action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
