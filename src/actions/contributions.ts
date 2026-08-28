"use server";

import {
  previewContributionCommand,
  recordContributionCommand,
  type ContributionPreview,
  type ContributionResult,
} from "@/lib/data/commands/contributions";
import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import { logError, redactError } from "@/lib/logging/logger";
import { resolveRateLimitActor } from "@/lib/security/rate-limit-context";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  previewContributionSchema,
  recordContributionSchema,
  type PreviewContributionInput,
  type RecordContributionInput,
} from "@/schemas/contribution";
import type { ActionResult } from "@/types/actions";

export async function recordContributionAction(
  input: RecordContributionInput,
): Promise<ActionResult<ContributionResult>> {
  const requestId = newRequestId();

  try {
    const parsed = recordContributionSchema.safeParse(input);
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

    return recordContributionCommand(parsed.data);
  } catch (error: unknown) {
    const redacted = redactError(error);
    logError({
      requestId,
      operation: "recordContributionAction",
      code: "INTERNAL_ERROR",
      message: `${redacted.name}: ${redacted.message}`,
    });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function previewContributionAction(
  input: PreviewContributionInput,
): Promise<ActionResult<ContributionPreview>> {
  const requestId = newRequestId();

  try {
    const parsed = previewContributionSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return previewContributionCommand(parsed.data);
  } catch (error: unknown) {
    const redacted = redactError(error);
    logError({
      requestId,
      operation: "previewContributionAction",
      code: "INTERNAL_ERROR",
      message: `${redacted.name}: ${redacted.message}`,
    });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
