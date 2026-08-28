"use server";

import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import {
  activateCycleCommand,
  closeCycleCommand,
  createCycleCommand,
  updateDraftCycleCommand,
  type CycleActivated,
  type CycleClosed,
  type CycleCreated,
  type CycleUpdated,
} from "@/lib/data/commands/cycles";
import {
  activateCycleSchema,
  closeCycleSchema,
  createCycleSchema,
  updateDraftCycleSchema,
  type ActivateCycleInput,
  type CloseCycleInput,
  type CreateCycleInput,
  type UpdateDraftCycleInput,
} from "@/schemas/cycle";
import type { ActionResult } from "@/types/actions";

export async function createCycleAction(
  input: CreateCycleInput,
): Promise<ActionResult<CycleCreated>> {
  const requestId = newRequestId();

  try {
    const parsed = createCycleSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return createCycleCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Create cycle action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function updateDraftCycleAction(
  input: UpdateDraftCycleInput,
): Promise<ActionResult<CycleUpdated>> {
  const requestId = newRequestId();

  try {
    const parsed = updateDraftCycleSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return updateDraftCycleCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Update draft cycle action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function activateCycleAction(
  input: ActivateCycleInput,
): Promise<ActionResult<CycleActivated>> {
  const requestId = newRequestId();

  try {
    const parsed = activateCycleSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return activateCycleCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Activate cycle action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function closeCycleAction(
  input: CloseCycleInput,
): Promise<ActionResult<CycleClosed>> {
  const requestId = newRequestId();

  try {
    const parsed = closeCycleSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return closeCycleCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Close cycle action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
