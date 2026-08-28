import { createServerSupabase } from "@/lib/supabase/server";
import type { BusinessDate, UUID } from "@/types/domain";

export interface CycleCollectionRow {
  snapshotId: string;
  positionId: string;
  positionCode: string;
  participantId: string;
  state: string;
  dailyRatePkr: string;
  obligationPkr: string;
  allocatedPkr: string;
  unpaidPkr: string;
  expectedByTodayPkr: string;
  aheadPkr: string;
  behindPkr: string;
}

export interface CycleCollectionReadModel {
  cycleId: string;
  expectedTotalPkr: string;
  allocatedTotalPkr: string;
  unpaidTotalPkr: string;
  expectedByTodayPkr: string;
  rows: CycleCollectionRow[];
}

export interface ParticipantProgressRow {
  snapshotId: string;
  cycleId: string;
  cycleNo: number;
  positionId: string;
  positionCode: string;
  state: string;
  dailyRatePkr: string;
  obligationPkr: string;
  allocatedPkr: string;
  unpaidPkr: string;
  expectedByDatePkr: string;
  aheadPkr: string;
  behindPkr: string;
}

export interface ParticipantProgressReadModel {
  participantId: string;
  asOfDate: BusinessDate;
  totalObligationPkr: string;
  totalAllocatedPkr: string;
  totalUnpaidPkr: string;
  rows: ParticipantProgressRow[];
}

function parseCycleCollectionRow(value: unknown): CycleCollectionRow | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.snapshotId !== "string" ||
    typeof row.positionId !== "string" ||
    typeof row.positionCode !== "string" ||
    typeof row.participantId !== "string" ||
    typeof row.state !== "string" ||
    typeof row.dailyRatePkr !== "string" ||
    typeof row.obligationPkr !== "string" ||
    typeof row.allocatedPkr !== "string" ||
    typeof row.unpaidPkr !== "string" ||
    typeof row.expectedByTodayPkr !== "string" ||
    typeof row.aheadPkr !== "string" ||
    typeof row.behindPkr !== "string"
  ) {
    return null;
  }

  return {
    snapshotId: row.snapshotId,
    positionId: row.positionId,
    positionCode: row.positionCode,
    participantId: row.participantId,
    state: row.state,
    dailyRatePkr: row.dailyRatePkr,
    obligationPkr: row.obligationPkr,
    allocatedPkr: row.allocatedPkr,
    unpaidPkr: row.unpaidPkr,
    expectedByTodayPkr: row.expectedByTodayPkr,
    aheadPkr: row.aheadPkr,
    behindPkr: row.behindPkr,
  };
}

function parseCycleCollection(value: unknown): CycleCollectionReadModel | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.cycleId !== "string" ||
    typeof row.expectedTotalPkr !== "string" ||
    typeof row.allocatedTotalPkr !== "string" ||
    typeof row.unpaidTotalPkr !== "string" ||
    typeof row.expectedByTodayPkr !== "string" ||
    !Array.isArray(row.rows)
  ) {
    return null;
  }

  const rows: CycleCollectionRow[] = [];
  for (const entry of row.rows) {
    const parsed = parseCycleCollectionRow(entry);
    if (!parsed) {
      return null;
    }
    rows.push(parsed);
  }

  return {
    cycleId: row.cycleId,
    expectedTotalPkr: row.expectedTotalPkr,
    allocatedTotalPkr: row.allocatedTotalPkr,
    unpaidTotalPkr: row.unpaidTotalPkr,
    expectedByTodayPkr: row.expectedByTodayPkr,
    rows,
  };
}

function parseParticipantProgressRow(
  value: unknown,
): ParticipantProgressRow | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.snapshotId !== "string" ||
    typeof row.cycleId !== "string" ||
    typeof row.cycleNo !== "number" ||
    typeof row.positionId !== "string" ||
    typeof row.positionCode !== "string" ||
    typeof row.state !== "string" ||
    typeof row.dailyRatePkr !== "string" ||
    typeof row.obligationPkr !== "string" ||
    typeof row.allocatedPkr !== "string" ||
    typeof row.unpaidPkr !== "string" ||
    typeof row.expectedByDatePkr !== "string" ||
    typeof row.aheadPkr !== "string" ||
    typeof row.behindPkr !== "string"
  ) {
    return null;
  }

  return {
    snapshotId: row.snapshotId,
    cycleId: row.cycleId,
    cycleNo: row.cycleNo,
    positionId: row.positionId,
    positionCode: row.positionCode,
    state: row.state,
    dailyRatePkr: row.dailyRatePkr,
    obligationPkr: row.obligationPkr,
    allocatedPkr: row.allocatedPkr,
    unpaidPkr: row.unpaidPkr,
    expectedByDatePkr: row.expectedByDatePkr,
    aheadPkr: row.aheadPkr,
    behindPkr: row.behindPkr,
  };
}

function parseParticipantProgress(
  value: unknown,
): ParticipantProgressReadModel | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.participantId !== "string" ||
    typeof row.asOfDate !== "string" ||
    typeof row.totalObligationPkr !== "string" ||
    typeof row.totalAllocatedPkr !== "string" ||
    typeof row.totalUnpaidPkr !== "string" ||
    !Array.isArray(row.rows)
  ) {
    return null;
  }

  const rows: ParticipantProgressRow[] = [];
  for (const entry of row.rows) {
    const parsed = parseParticipantProgressRow(entry);
    if (!parsed) {
      return null;
    }
    rows.push(parsed);
  }

  return {
    participantId: row.participantId,
    asOfDate: row.asOfDate as BusinessDate,
    totalObligationPkr: row.totalObligationPkr,
    totalAllocatedPkr: row.totalAllocatedPkr,
    totalUnpaidPkr: row.totalUnpaidPkr,
    rows,
  };
}

export async function getCycleCollection(
  groupId: UUID,
  cycleId: UUID,
): Promise<CycleCollectionReadModel> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("get_cycle_collection", {
      p_group_id: groupId,
      p_cycle_id: cycleId,
    });

    if (error) {
      console.error("Cycle collection read failed.", {
        groupId,
        cycleId,
        message: error.message,
      });
      throw new Error("Cycle collection could not be loaded.");
    }

    const parsed = parseCycleCollection(data);
    if (!parsed) {
      throw new Error("Cycle collection response was invalid.");
    }

    return parsed;
  } catch (error: unknown) {
    console.error("Cycle collection reader failed.", { groupId, cycleId, error });
    throw error instanceof Error
      ? error
      : new Error("Cycle collection could not be loaded.");
  }
}

export async function getParticipantProgress(
  groupId: UUID,
  participantId: UUID,
  asOfDate: BusinessDate,
): Promise<ParticipantProgressReadModel> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("get_participant_progress", {
      p_group_id: groupId,
      p_participant_id: participantId,
      p_as_of_date: asOfDate,
    });

    if (error) {
      console.error("Participant progress read failed.", {
        groupId,
        participantId,
        asOfDate,
        message: error.message,
      });
      throw new Error("Participant progress could not be loaded.");
    }

    const parsed = parseParticipantProgress(data);
    if (!parsed) {
      throw new Error("Participant progress response was invalid.");
    }

    return parsed;
  } catch (error: unknown) {
    console.error("Participant progress reader failed.", {
      groupId,
      participantId,
      asOfDate,
      error,
    });
    throw error instanceof Error
      ? error
      : new Error("Participant progress could not be loaded.");
  }
}
