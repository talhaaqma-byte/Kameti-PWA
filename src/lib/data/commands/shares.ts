import { callRpc } from "@/lib/data/rpc/callRpc";
import type { ActionResult } from "@/types/actions";
import type {
  AddSharePositionInput,
  SchedulePositionRateInput,
  TransferSharePositionInput,
} from "@/schemas/share";

export interface SharePositionCreated {
  positionId: string;
  replayed: boolean;
}

export interface PositionRateScheduled {
  positionId: string;
  ratePeriodId: string;
  newDailyRatePkr: string;
  reallocatedPkr: string;
  replayed: boolean;
}

export interface SharePositionTransferred {
  positionId: string;
  ownershipPeriodId: string;
  toParticipantId: string;
  replayed: boolean;
}

function parseSharePositionCreated(value: unknown): SharePositionCreated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.positionId !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    positionId: row.positionId,
    replayed: row.replayed,
  };
}

function parsePositionRateScheduled(
  value: unknown,
): PositionRateScheduled | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.positionId !== "string" ||
    typeof row.ratePeriodId !== "string" ||
    typeof row.newDailyRatePkr !== "string" ||
    typeof row.reallocatedPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    positionId: row.positionId,
    ratePeriodId: row.ratePeriodId,
    newDailyRatePkr: row.newDailyRatePkr,
    reallocatedPkr: row.reallocatedPkr,
    replayed: row.replayed,
  };
}

function parseSharePositionTransferred(
  value: unknown,
): SharePositionTransferred | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.positionId !== "string" ||
    typeof row.ownershipPeriodId !== "string" ||
    typeof row.toParticipantId !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    positionId: row.positionId,
    ownershipPeriodId: row.ownershipPeriodId,
    toParticipantId: row.toParticipantId,
    replayed: row.replayed,
  };
}

export async function addSharePositionCommand(
  input: AddSharePositionInput,
): Promise<ActionResult<SharePositionCreated>> {
  return callRpc(
    "rpc_add_share_position",
    {
      p_group_id: input.groupId,
      p_participant_id: input.participantId,
      p_position_code: input.positionCode,
      p_daily_rate_pkr: Number(input.dailyRatePkr),
      p_starts_cycle_no: input.startsCycleNo,
      p_reason: input.reason,
      p_idempotency_key: input.idempotencyKey,
    },
    parseSharePositionCreated,
  );
}

export async function schedulePositionRateCommand(
  input: SchedulePositionRateInput,
): Promise<ActionResult<PositionRateScheduled>> {
  return callRpc(
    "rpc_schedule_position_rate",
    {
      p_group_id: input.groupId,
      p_position_id: input.positionId,
      p_new_daily_rate_pkr: Number(input.newDailyRatePkr),
      p_effective_cycle_no: input.effectiveCycleNo,
      p_reason: input.reason,
      p_idempotency_key: input.idempotencyKey,
    },
    parsePositionRateScheduled,
  );
}

export async function transferSharePositionCommand(
  input: TransferSharePositionInput,
): Promise<ActionResult<SharePositionTransferred>> {
  return callRpc(
    "rpc_transfer_share_position",
    {
      p_group_id: input.groupId,
      p_position_id: input.positionId,
      p_to_participant_id: input.toParticipantId,
      p_effective_cycle_no: input.effectiveCycleNo,
      p_reason: input.reason,
      p_idempotency_key: input.idempotencyKey,
    },
    parseSharePositionTransferred,
  );
}
