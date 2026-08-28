import { callRpc } from "@/lib/data/rpc/callRpc";
import type { ActionResult } from "@/types/actions";
import type {
  ActivateCycleInput,
  CloseCycleInput,
  CreateCycleInput,
  UpdateDraftCycleInput,
} from "@/schemas/cycle";

export interface CycleCreated {
  cycleId: string;
  cycleNo: number;
  version: number;
  replayed: boolean;
}

export interface CycleUpdated {
  cycleId: string;
  startDate: string;
  endDate: string;
  version: number;
  replayed: boolean;
}

export interface CycleActivated {
  cycleId: string;
  snapshotCount: number;
  totalExpectedPkr: string;
  replayed: boolean;
}

export interface CycleClosed {
  cycleId: string;
  status: string;
  replayed: boolean;
}

function parseCycleCreated(value: unknown): CycleCreated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.cycleId !== "string" ||
    typeof row.cycleNo !== "number" ||
    typeof row.version !== "number" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    cycleId: row.cycleId,
    cycleNo: row.cycleNo,
    version: row.version,
    replayed: row.replayed,
  };
}

function parseCycleUpdated(value: unknown): CycleUpdated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.cycleId !== "string" ||
    typeof row.startDate !== "string" ||
    typeof row.endDate !== "string" ||
    typeof row.version !== "number" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    cycleId: row.cycleId,
    startDate: row.startDate,
    endDate: row.endDate,
    version: row.version,
    replayed: row.replayed,
  };
}

function parseCycleActivated(value: unknown): CycleActivated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.cycleId !== "string" ||
    typeof row.snapshotCount !== "number" ||
    typeof row.totalExpectedPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    cycleId: row.cycleId,
    snapshotCount: row.snapshotCount,
    totalExpectedPkr: row.totalExpectedPkr,
    replayed: row.replayed,
  };
}

function parseCycleClosed(value: unknown): CycleClosed | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.cycleId !== "string" ||
    typeof row.status !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    cycleId: row.cycleId,
    status: row.status,
    replayed: row.replayed,
  };
}

export async function createCycleCommand(
  input: CreateCycleInput,
): Promise<ActionResult<CycleCreated>> {
  return callRpc(
    "rpc_create_cycle",
    {
      p_group_id: input.groupId,
      p_cycle_no: input.cycleNo,
      p_start_date: input.startDate,
      p_end_date: input.endDate,
      p_idempotency_key: input.idempotencyKey,
    },
    parseCycleCreated,
  );
}

export async function updateDraftCycleCommand(
  input: UpdateDraftCycleInput,
): Promise<ActionResult<CycleUpdated>> {
  return callRpc(
    "rpc_update_draft_cycle",
    {
      p_group_id: input.groupId,
      p_cycle_id: input.cycleId,
      p_start_date: input.startDate,
      p_end_date: input.endDate,
      p_expected_version: input.expectedVersion,
      p_idempotency_key: input.idempotencyKey,
    },
    parseCycleUpdated,
  );
}

export async function activateCycleCommand(
  input: ActivateCycleInput,
): Promise<ActionResult<CycleActivated>> {
  return callRpc(
    "rpc_activate_cycle",
    {
      p_group_id: input.groupId,
      p_cycle_id: input.cycleId,
      p_idempotency_key: input.idempotencyKey,
    },
    parseCycleActivated,
  );
}

export async function closeCycleCommand(
  input: CloseCycleInput,
): Promise<ActionResult<CycleClosed>> {
  return callRpc(
    "rpc_close_cycle",
    {
      p_group_id: input.groupId,
      p_cycle_id: input.cycleId,
      p_closed_on: input.closedOn,
      p_idempotency_key: input.idempotencyKey,
    },
    parseCycleClosed,
  );
}
