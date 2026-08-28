"use server";

import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import {
  addSharePositionCommand,
  schedulePositionRateCommand,
  transferSharePositionCommand,
  type PositionRateScheduled,
  type SharePositionCreated,
  type SharePositionTransferred,
} from "@/lib/data/commands/shares";
import {
  addSharePositionSchema,
  schedulePositionRateSchema,
  transferSharePositionSchema,
  type AddSharePositionInput,
  type SchedulePositionRateInput,
  type TransferSharePositionInput,
} from "@/schemas/share";
import type { ActionResult } from "@/types/actions";

export async function addSharePositionAction(
  input: AddSharePositionInput,
): Promise<ActionResult<SharePositionCreated>> {
  const requestId = newRequestId();

  try {
    const parsed = addSharePositionSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return addSharePositionCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Add share position action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function schedulePositionRateAction(
  input: SchedulePositionRateInput,
): Promise<ActionResult<PositionRateScheduled>> {
  const requestId = newRequestId();

  try {
    const parsed = schedulePositionRateSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return schedulePositionRateCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Schedule position rate action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function transferSharePositionAction(
  input: TransferSharePositionInput,
): Promise<ActionResult<SharePositionTransferred>> {
  const requestId = newRequestId();

  try {
    const parsed = transferSharePositionSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return transferSharePositionCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Transfer share position action failed.", {
      requestId,
      error,
    });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
