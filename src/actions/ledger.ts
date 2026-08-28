"use server";

import {
  reverseFinancialEntryCommand,
  type FinancialEntryReversed,
} from "@/lib/data/commands/ledger";
import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import { logError, redactError } from "@/lib/logging/logger";
import { resolveRateLimitActor } from "@/lib/security/rate-limit-context";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  reverseFinancialEntrySchema,
  type ReverseFinancialEntryInput,
} from "@/schemas/ledger";
import type { ActionResult } from "@/types/actions";

export async function reverseFinancialEntryAction(
  input: ReverseFinancialEntryInput,
): Promise<ActionResult<FinancialEntryReversed>> {
  const requestId = newRequestId();
  try {
    const parsed = reverseFinancialEntrySchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const { actorId, ip } = await resolveRateLimitActor();
    const limited = enforceRateLimit({
      operation: "reversal",
      actorId,
      groupId: parsed.data.groupId,
      ip,
      requestId,
    });
    if (limited) {
      return limited;
    }

    return reverseFinancialEntryCommand(parsed.data);
  } catch (error: unknown) {
    const redacted = redactError(error);
    logError({
      requestId,
      operation: "reverseFinancialEntryAction",
      code: "INTERNAL_ERROR",
      message: `${redacted.name}: ${redacted.message}`,
    });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
