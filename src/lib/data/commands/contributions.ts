import { callRpc } from "@/lib/data/rpc/callRpc";
import type {
  PreviewContributionInput,
  RecordContributionInput,
} from "@/schemas/contribution";
import type { ActionResult } from "@/types/actions";
import type { UUID } from "@/types/domain";

export interface ContributionAllocation {
  cycleId: UUID;
  positionId: UUID;
  amountPkr: string;
  allocationOrder: number;
}

export interface ContributionResult {
  contributionId: UUID;
  ledgerEntryId: UUID;
  amountPkr: string;
  allocations: ContributionAllocation[];
  cashAfterPkr: string;
  replayed: boolean;
}

export interface ContributionPreview {
  amountPkr: string;
  allocations: ContributionAllocation[];
}

function parseAllocation(value: unknown): ContributionAllocation | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.cycleId !== "string" ||
    typeof row.positionId !== "string" ||
    typeof row.amountPkr !== "string" ||
    typeof row.allocationOrder !== "number"
  ) {
    return null;
  }

  return {
    cycleId: row.cycleId as UUID,
    positionId: row.positionId as UUID,
    amountPkr: row.amountPkr,
    allocationOrder: row.allocationOrder,
  };
}

function parseAllocations(value: unknown): ContributionAllocation[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const allocations: ContributionAllocation[] = [];
  for (const entry of value) {
    const parsed = parseAllocation(entry);
    if (!parsed) {
      return null;
    }
    allocations.push(parsed);
  }

  return allocations;
}

function parseContributionResult(value: unknown): ContributionResult | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  const allocations = parseAllocations(row.allocations);
  if (
    typeof row.contributionId !== "string" ||
    typeof row.ledgerEntryId !== "string" ||
    typeof row.amountPkr !== "string" ||
    typeof row.cashAfterPkr !== "string" ||
    allocations === null
  ) {
    return null;
  }

  return {
    contributionId: row.contributionId as UUID,
    ledgerEntryId: row.ledgerEntryId as UUID,
    amountPkr: row.amountPkr,
    allocations,
    cashAfterPkr: row.cashAfterPkr,
    replayed: typeof row.replayed === "boolean" ? row.replayed : false,
  };
}

function parseContributionPreview(value: unknown): ContributionPreview | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  const allocations = parseAllocations(row.allocations);
  if (typeof row.amountPkr !== "string" || allocations === null) {
    return null;
  }

  return {
    amountPkr: row.amountPkr,
    allocations,
  };
}

export async function recordContributionCommand(
  input: RecordContributionInput,
): Promise<ActionResult<ContributionResult>> {
  return callRpc(
    "rpc_record_contribution",
    {
      p_group_id: input.groupId,
      p_participant_id: input.participantId,
      p_amount_pkr: Number(input.amountPkr),
      p_transaction_date: input.transactionDate,
      p_reference: input.reference ?? null,
      p_notes: input.notes ?? null,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseContributionResult,
  );
}

export async function previewContributionCommand(
  input: PreviewContributionInput,
): Promise<ActionResult<ContributionPreview>> {
  return callRpc(
    "rpc_preview_contribution_allocation",
    {
      p_group_id: input.groupId,
      p_participant_id: input.participantId,
      p_amount_pkr: Number(input.amountPkr),
    } as never,
    parseContributionPreview,
  );
}
