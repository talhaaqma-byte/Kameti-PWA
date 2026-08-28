"use server";

import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import {
  createParticipantCommand,
  updatePersonCommand,
  type ParticipantCreated,
  type PersonUpdated,
} from "@/lib/data/commands/participant";
import {
  createParticipantSchema,
  updatePersonSchema,
  type CreateParticipantInput,
  type UpdatePersonInput,
} from "@/schemas/participant";
import type { ActionResult } from "@/types/actions";

export async function createParticipantAction(
  input: CreateParticipantInput,
): Promise<ActionResult<ParticipantCreated>> {
  const requestId = newRequestId();

  try {
    const parsed = createParticipantSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return createParticipantCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Create participant action failed.", {
      requestId,
      error,
    });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function updatePersonAction(
  input: UpdatePersonInput,
): Promise<ActionResult<PersonUpdated>> {
  const requestId = newRequestId();

  try {
    const parsed = updatePersonSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    return updatePersonCommand(parsed.data);
  } catch (error: unknown) {
    console.error("Update person action failed.", {
      requestId,
      error,
    });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
