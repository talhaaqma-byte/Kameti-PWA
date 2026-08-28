import { callRpc } from "@/lib/data/rpc/callRpc";
import type { ActionResult } from "@/types/actions";
import type { Json } from "@/types/database.generated";
import type {
  CreateParticipantInput,
  UpdatePersonInput,
} from "@/schemas/participant";

export interface ParticipantCreated {
  personId: string;
  participantId: string;
  positionIds: string[];
  replayed: boolean;
}

export interface PersonUpdated {
  personId: string;
  displayName: string;
  phoneE164: string | null;
  notes: string | null;
  version: number;
  replayed: boolean;
}

function parseParticipantCreated(value: unknown): ParticipantCreated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.personId !== "string" ||
    typeof row.participantId !== "string" ||
    !Array.isArray(row.positionIds) ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    personId: row.personId,
    participantId: row.participantId,
    positionIds: row.positionIds.filter(
      (entry): entry is string => typeof entry === "string",
    ),
    replayed: row.replayed,
  };
}

function parsePersonUpdated(value: unknown): PersonUpdated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.personId !== "string" ||
    typeof row.displayName !== "string" ||
    typeof row.version !== "number" ||
    typeof row.replayed !== "boolean" ||
    (row.phoneE164 !== null &&
      row.phoneE164 !== undefined &&
      typeof row.phoneE164 !== "string") ||
    (row.notes !== null &&
      row.notes !== undefined &&
      typeof row.notes !== "string")
  ) {
    return null;
  }

  return {
    personId: row.personId,
    displayName: row.displayName,
    phoneE164:
      typeof row.phoneE164 === "string" ? row.phoneE164 : null,
    notes: typeof row.notes === "string" ? row.notes : null,
    version: row.version,
    replayed: row.replayed,
  };
}

export async function createParticipantCommand(
  input: CreateParticipantInput,
): Promise<ActionResult<ParticipantCreated>> {
  return callRpc(
    "rpc_create_participant",
    {
      p_group_id: input.groupId,
      p_display_name: input.displayName,
      p_phone_e164: input.phoneE164 ?? "",
      p_participant_number: input.participantNumber,
      p_enrolled_from_cycle_no: input.enrolledFromCycleNo,
      p_initial_positions: input.initialPositions.map((position) => ({
        positionCode: position.positionCode,
        dailyRatePkr: position.dailyRatePkr,
      })) as Json,
      p_idempotency_key: input.idempotencyKey,
    },
    parseParticipantCreated,
  );
}

export async function updatePersonCommand(
  input: UpdatePersonInput,
): Promise<ActionResult<PersonUpdated>> {
  return callRpc(
    "rpc_update_person",
    {
      p_group_id: input.groupId,
      p_person_id: input.personId,
      p_display_name: input.displayName,
      p_phone_e164: input.phoneE164 ?? "",
      p_notes: input.notes ?? "",
      p_expected_version: input.expectedVersion,
      p_idempotency_key: input.idempotencyKey,
    },
    parsePersonUpdated,
  );
}
