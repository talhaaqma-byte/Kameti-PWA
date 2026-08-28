"use server";

import {
  activateCutoverCommand,
  createCutoverDraftCommand,
  deleteCutoverLineCommand,
  upsertCutoverLineCommand,
  validateCutoverCommand,
  type CutoverActivated,
  type CutoverDraftCreated,
  type CutoverLineDeleted,
  type CutoverLineMutation,
} from "@/lib/data/commands/cutover";
import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import {
  createCutoverDraftSchema,
  cutoverActivationSchema,
  deleteCutoverLineSchema,
  upsertCutoverLineSchema,
  validateCutoverSchema,
  type ActivateCutoverInput,
  type CreateCutoverDraftInput,
  type CutoverActivationInput,
  type DeleteCutoverLineInput,
  type UpsertCutoverLineInput,
  type ValidateCutoverInput,
} from "@/schemas/cutover";
import type { CutoverValidation } from "@/types/cutover";
import type { ActionResult } from "@/types/actions";

export async function createCutoverDraftAction(
  input: CreateCutoverDraftInput,
): Promise<ActionResult<CutoverDraftCreated>> {
  const requestId = newRequestId();

  try {
    const parsed = createCutoverDraftSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return createCutoverDraftCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Create cutover draft action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function upsertCutoverLineAction(
  input: UpsertCutoverLineInput,
): Promise<ActionResult<CutoverLineMutation>> {
  const requestId = newRequestId();

  try {
    const parsed = upsertCutoverLineSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return upsertCutoverLineCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Upsert cutover line action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function deleteCutoverLineAction(
  input: DeleteCutoverLineInput,
): Promise<ActionResult<CutoverLineDeleted>> {
  const requestId = newRequestId();

  try {
    const parsed = deleteCutoverLineSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return deleteCutoverLineCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Delete cutover line action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function validateCutoverAction(
  input: ValidateCutoverInput,
): Promise<ActionResult<CutoverValidation>> {
  const requestId = newRequestId();

  try {
    const parsed = validateCutoverSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return validateCutoverCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Validate cutover action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function activateCutoverAction(
  input: CutoverActivationInput,
): Promise<ActionResult<CutoverActivated>> {
  const requestId = newRequestId();

  try {
    const parsed = cutoverActivationSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const activationInput: ActivateCutoverInput = {
      groupId: parsed.data.groupId,
      batchId: parsed.data.batchId,
      inputHash: parsed.data.inputHash,
      expectedVersion: parsed.data.expectedVersion,
      idempotencyKey: parsed.data.idempotencyKey,
    };

    return activateCutoverCommand(activationInput);
  } catch (error: unknown) {
    console.error("Activate cutover action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
