import { callRpc } from "@/lib/data/rpc/callRpc";
import type {
  ActivateCutoverInput,
  CreateCutoverDraftInput,
  DeleteCutoverLineInput,
  UpsertCutoverLineInput,
  ValidateCutoverInput,
} from "@/schemas/cutover";
import type { CutoverValidation } from "@/types/cutover";
import type { Json } from "@/types/database.generated";
import type { ActionResult } from "@/types/actions";
import type { BusinessDate, UUID } from "@/types/domain";

export interface CutoverDraftCreated {
  batchId: UUID;
  version: number;
  asOfDate: BusinessDate;
  declaredPhysicalCashPkr: string;
  replayed: boolean;
}

export interface CutoverLineMutation {
  lineId: UUID;
  batchId: UUID;
  version: number;
  replayed: boolean;
}

export interface CutoverLineDeleted {
  batchId: UUID;
  version: number;
  replayed: boolean;
}

export interface CutoverActivated {
  batchId: UUID;
  status: string;
  cashAfterPkr: string;
  replayed: boolean;
}

function parseCutoverDraftCreated(value: unknown): CutoverDraftCreated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.batchId !== "string" ||
    typeof row.version !== "number" ||
    typeof row.asOfDate !== "string" ||
    typeof row.declaredPhysicalCashPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    batchId: row.batchId as UUID,
    version: row.version,
    asOfDate: row.asOfDate as BusinessDate,
    declaredPhysicalCashPkr: row.declaredPhysicalCashPkr,
    replayed: row.replayed,
  };
}

function parseCutoverLineMutation(value: unknown): CutoverLineMutation | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.lineId !== "string" ||
    typeof row.batchId !== "string" ||
    typeof row.version !== "number" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    lineId: row.lineId as UUID,
    batchId: row.batchId as UUID,
    version: row.version,
    replayed: row.replayed,
  };
}

function parseCutoverLineDeleted(value: unknown): CutoverLineDeleted | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.batchId !== "string" ||
    typeof row.version !== "number" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    batchId: row.batchId as UUID,
    version: row.version,
    replayed: row.replayed,
  };
}

function parseCutoverValidation(value: unknown): CutoverValidation | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.batchId !== "string" ||
    typeof row.valid !== "boolean" ||
    typeof row.inputHash !== "string" ||
    typeof row.declaredCashPkr !== "string" ||
    typeof row.computedCashPkr !== "string" ||
    typeof row.differencePkr !== "string" ||
    !Array.isArray(row.issues) ||
    typeof row.preview !== "object" ||
    row.preview === null
  ) {
    return null;
  }

  const preview = row.preview as Record<string, unknown>;
  if (
    typeof preview.contributionAllocations !== "number" ||
    typeof preview.awards !== "number" ||
    typeof preview.beneficiaries !== "number" ||
    typeof preview.loans !== "number" ||
    typeof preview.ledgerEntries !== "number"
  ) {
    return null;
  }

  const issues = row.issues.flatMap((issue) => {
    if (typeof issue !== "object" || issue === null) {
      return [];
    }
    const entry = issue as Record<string, unknown>;
    if (typeof entry.code !== "string") {
      return [];
    }
    return [
      {
        code: entry.code,
        lineId: typeof entry.lineId === "string" ? (entry.lineId as UUID) : undefined,
        field: typeof entry.field === "string" ? entry.field : undefined,
      },
    ];
  });

  return {
    batchId: row.batchId as UUID,
    valid: row.valid,
    inputHash: row.inputHash,
    declaredCashPkr: row.declaredCashPkr,
    computedCashPkr: row.computedCashPkr,
    differencePkr: row.differencePkr,
    issues,
    preview: {
      contributionAllocations: preview.contributionAllocations,
      awards: preview.awards,
      beneficiaries: preview.beneficiaries,
      loans: preview.loans,
      ledgerEntries: preview.ledgerEntries,
    },
    version: typeof row.version === "number" ? row.version : undefined,
  };
}

function parseCutoverActivated(value: unknown): CutoverActivated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.batchId !== "string" ||
    typeof row.status !== "string" ||
    typeof row.cashAfterPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    batchId: row.batchId as UUID,
    status: row.status,
    cashAfterPkr: row.cashAfterPkr,
    replayed: row.replayed,
  };
}

export async function createCutoverDraftCommand(
  input: CreateCutoverDraftInput,
): Promise<ActionResult<CutoverDraftCreated>> {
  return callRpc(
    "rpc_create_cutover_draft",
    {
      p_group_id: input.groupId,
      p_as_of_date: input.asOfDate,
      p_declared_physical_cash_pkr: Number(input.declaredPhysicalCashPkr),
      p_idempotency_key: input.idempotencyKey,
    },
    parseCutoverDraftCreated,
  );
}

export async function upsertCutoverLineCommand(
  input: UpsertCutoverLineInput,
): Promise<ActionResult<CutoverLineMutation>> {
  return callRpc(
    "rpc_upsert_cutover_line",
    {
      p_group_id: input.groupId,
      p_batch_id: input.batchId,
      p_line_id: input.lineId,
      p_line_kind: input.lineKind,
      p_amount_pkr: Number(input.amountPkr),
      p_effective_date: input.effectiveDate,
      p_participant_id: input.participantId,
      p_source_reference: input.sourceReference,
      p_metadata: input.metadata as Json,
      p_expected_batch_version: input.expectedBatchVersion,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseCutoverLineMutation,
  );
}

export async function deleteCutoverLineCommand(
  input: DeleteCutoverLineInput,
): Promise<ActionResult<CutoverLineDeleted>> {
  return callRpc(
    "rpc_delete_cutover_line",
    {
      p_group_id: input.groupId,
      p_batch_id: input.batchId,
      p_line_id: input.lineId,
      p_expected_batch_version: input.expectedBatchVersion,
      p_idempotency_key: input.idempotencyKey,
    },
    parseCutoverLineDeleted,
  );
}

export async function validateCutoverCommand(
  input: ValidateCutoverInput,
): Promise<ActionResult<CutoverValidation>> {
  return callRpc(
    "rpc_validate_cutover",
    {
      p_group_id: input.groupId,
      p_batch_id: input.batchId,
      p_expected_version: input.expectedVersion,
      p_idempotency_key: input.idempotencyKey,
    },
    parseCutoverValidation,
  );
}

export async function activateCutoverCommand(
  input: ActivateCutoverInput,
): Promise<ActionResult<CutoverActivated>> {
  return callRpc(
    "rpc_activate_cutover",
    {
      p_group_id: input.groupId,
      p_batch_id: input.batchId,
      p_input_hash: input.inputHash,
      p_expected_version: input.expectedVersion,
      p_idempotency_key: input.idempotencyKey,
    },
    parseCutoverActivated,
  );
}
