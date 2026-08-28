import { callRpc } from "@/lib/data/rpc/callRpc";
import type {
  ReplacementInput,
  ReverseFinancialEntryInput,
} from "@/schemas/ledger";
import type { ActionResult } from "@/types/actions";
import type { UUID } from "@/types/domain";

export interface FinancialEntryReversed {
  reversalId: UUID;
  reversalLedgerEntryId: UUID;
  cashAfterPkr: string;
  replacementEntityId: UUID | null;
  replayed: boolean;
}

function replacementToJson(
  replacement: ReplacementInput | null | undefined,
): Record<string, unknown> | null {
  if (!replacement) {
    return null;
  }

  switch (replacement.type) {
    case "contribution":
      return {
        type: "contribution",
        participantId: replacement.participantId,
        amountPkr: replacement.amountPkr,
        transactionDate: replacement.transactionDate,
        reference: replacement.reference ?? null,
        notes: replacement.notes ?? null,
        idempotencyKey: replacement.idempotencyKey,
      };
    case "loanDisbursement":
      return {
        type: "loanDisbursement",
        borrowerId: replacement.borrowerId,
        loanNumber: replacement.loanNumber,
        principalPkr: replacement.principalPkr,
        disbursedOn: replacement.disbursedOn,
        notes: replacement.notes ?? null,
        idempotencyKey: replacement.idempotencyKey,
      };
    case "loanRepayment":
      return {
        type: "loanRepayment",
        loanId: replacement.loanId,
        amountPkr: replacement.amountPkr,
        transactionDate: replacement.transactionDate,
        reference: replacement.reference ?? null,
        notes: replacement.notes ?? null,
        idempotencyKey: replacement.idempotencyKey,
      };
    case "payout":
      return {
        type: "payout",
        awardBeneficiaryId: replacement.awardBeneficiaryId,
        amountPkr: replacement.amountPkr,
        transactionDate: replacement.transactionDate,
        reference: replacement.reference ?? null,
        notes: replacement.notes ?? null,
        idempotencyKey: replacement.idempotencyKey,
      };
    case "otherMoney":
      return {
        type: "otherMoney",
        kind: replacement.kind,
        amountPkr: replacement.amountPkr,
        transactionDate: replacement.transactionDate,
        reason: replacement.reason,
        reference: replacement.reference ?? null,
        idempotencyKey: replacement.idempotencyKey,
      };
  }
}

function parseFinancialEntryReversed(
  value: unknown,
): FinancialEntryReversed | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.reversalId !== "string" ||
    typeof row.reversalLedgerEntryId !== "string" ||
    typeof row.cashAfterPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    reversalId: row.reversalId as UUID,
    reversalLedgerEntryId: row.reversalLedgerEntryId as UUID,
    cashAfterPkr: row.cashAfterPkr,
    replacementEntityId:
      typeof row.replacementEntityId === "string"
        ? (row.replacementEntityId as UUID)
        : null,
    replayed: row.replayed,
  };
}

export async function reverseFinancialEntryCommand(
  input: ReverseFinancialEntryInput,
): Promise<ActionResult<FinancialEntryReversed>> {
  return callRpc(
    "rpc_reverse_financial_entry",
    {
      p_group_id: input.groupId,
      p_original_ledger_entry_id: input.originalLedgerEntryId,
      p_reversal_date: input.reversalDate,
      p_reason: input.reason,
      p_replacement: replacementToJson(input.replacement),
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseFinancialEntryReversed,
  );
}
