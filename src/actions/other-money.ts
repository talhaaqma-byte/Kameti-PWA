"use server";

import {
  recordOtherMoneyCommand,
  type OtherMoneyRecorded,
} from "@/lib/data/commands/other-money";
import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import { logError, redactError } from "@/lib/logging/logger";
import { resolveRateLimitActor } from "@/lib/security/rate-limit-context";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  recordOtherMoneySchema,
  type RecordOtherMoneyInput,
} from "@/schemas/other-money";
import type { ActionResult } from "@/types/actions";

export async function recordOtherMoneyAction(
  input: RecordOtherMoneyInput,
): Promise<ActionResult<OtherMoneyRecorded>> {
  const requestId = newRequestId();
  try {
    const parsed = recordOtherMoneySchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const { actorId, ip } = await resolveRateLimitActor();
    const limited = enforceRateLimit({
      operation: "financial_write",
      actorId,
      groupId: parsed.data.groupId,
      ip,
      requestId,
    });
    if (limited) {
      return limited;
    }

    return recordOtherMoneyCommand(parsed.data);
  } catch (error: unknown) {
    const redacted = redactError(error);
    logError({
      requestId,
      operation: "recordOtherMoneyAction",
      code: "INTERNAL_ERROR",
      message: `${redacted.name}: ${redacted.message}`,
    });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
