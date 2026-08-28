import { callRpc } from "@/lib/data/rpc/callRpc";
import type { ConfirmAwardInput, RecordPayoutInput } from "@/schemas/award";
import type { ActionResult } from "@/types/actions";
import type { UUID } from "@/types/domain";

export interface AwardBeneficiaryResult {
  beneficiaryId: UUID;
  personId: UUID;
  entitlementPkr: string;
}

export interface AwardConfirmed {
  awardId: UUID;
  cycleId: UUID;
  positionIds: UUID[];
  totalEntitlementPkr: string;
  beneficiaries: AwardBeneficiaryResult[];
  replayed: boolean;
}

export interface PayoutRecorded {
  payoutId: UUID;
  ledgerEntryId: UUID;
  awardBeneficiaryId: UUID;
  amountPkr: string;
  remainingEntitlementPkr: string;
  awardStatus: string;
  cashAfterPkr: string;
  replayed: boolean;
}

function parseAwardConfirmed(value: unknown): AwardConfirmed | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.awardId !== "string" ||
    typeof row.cycleId !== "string" ||
    !Array.isArray(row.positionIds) ||
    typeof row.totalEntitlementPkr !== "string" ||
    !Array.isArray(row.beneficiaries) ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  const positionIds: UUID[] = [];
  for (const id of row.positionIds) {
    if (typeof id !== "string") {
      return null;
    }
    positionIds.push(id as UUID);
  }

  const beneficiaries: AwardBeneficiaryResult[] = [];
  for (const entry of row.beneficiaries) {
    if (typeof entry !== "object" || entry === null) {
      return null;
    }
    const beneficiary = entry as Record<string, unknown>;
    if (
      typeof beneficiary.beneficiaryId !== "string" ||
      typeof beneficiary.personId !== "string" ||
      typeof beneficiary.entitlementPkr !== "string"
    ) {
      return null;
    }
    beneficiaries.push({
      beneficiaryId: beneficiary.beneficiaryId as UUID,
      personId: beneficiary.personId as UUID,
      entitlementPkr: beneficiary.entitlementPkr,
    });
  }

  return {
    awardId: row.awardId as UUID,
    cycleId: row.cycleId as UUID,
    positionIds,
    totalEntitlementPkr: row.totalEntitlementPkr,
    beneficiaries,
    replayed: row.replayed,
  };
}

function parsePayoutRecorded(value: unknown): PayoutRecorded | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.payoutId !== "string" ||
    typeof row.ledgerEntryId !== "string" ||
    typeof row.amountPkr !== "string" ||
    typeof row.remainingEntitlementPkr !== "string" ||
    typeof row.cashAfterPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    payoutId: row.payoutId as UUID,
    ledgerEntryId: row.ledgerEntryId as UUID,
    awardBeneficiaryId:
      typeof row.awardBeneficiaryId === "string"
        ? (row.awardBeneficiaryId as UUID)
        : ("" as UUID),
    amountPkr: row.amountPkr,
    remainingEntitlementPkr: row.remainingEntitlementPkr,
    awardStatus:
      typeof row.awardStatus === "string" ? row.awardStatus : "unknown",
    cashAfterPkr: row.cashAfterPkr,
    replayed: row.replayed,
  };
}

export async function confirmAwardCommand(
  input: ConfirmAwardInput,
): Promise<ActionResult<AwardConfirmed>> {
  return callRpc(
    "rpc_confirm_award",
    {
      p_group_id: input.groupId,
      p_cycle_id: input.cycleId,
      p_position_ids: input.positionIds,
      p_confirmed_on: input.confirmedOn,
      p_notes: input.notes ?? null,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseAwardConfirmed,
  );
}

export async function recordPayoutCommand(
  input: RecordPayoutInput,
): Promise<ActionResult<PayoutRecorded>> {
  return callRpc(
    "rpc_record_payout",
    {
      p_group_id: input.groupId,
      p_award_beneficiary_id: input.awardBeneficiaryId,
      p_amount_pkr: Number(input.amountPkr),
      p_transaction_date: input.transactionDate,
      p_reference: input.reference ?? null,
      p_notes: input.notes ?? null,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parsePayoutRecorded,
  );
}
