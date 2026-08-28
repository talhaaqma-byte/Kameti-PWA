import { callRpc } from "@/lib/data/rpc/callRpc";
import type { RecordOtherMoneyInput } from "@/schemas/other-money";
import type { ActionResult } from "@/types/actions";
import type { UUID } from "@/types/domain";

export interface OtherMoneyRecorded {
  otherTransactionId: UUID;
  ledgerEntryId: UUID;
  cashAfterPkr: string;
  replayed: boolean;
}

function parseOtherMoneyRecorded(value: unknown): OtherMoneyRecorded | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.otherTransactionId !== "string" ||
    typeof row.ledgerEntryId !== "string" ||
    typeof row.cashAfterPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    otherTransactionId: row.otherTransactionId as UUID,
    ledgerEntryId: row.ledgerEntryId as UUID,
    cashAfterPkr: row.cashAfterPkr,
    replayed: row.replayed,
  };
}

export async function recordOtherMoneyCommand(
  input: RecordOtherMoneyInput,
): Promise<ActionResult<OtherMoneyRecorded>> {
  return callRpc(
    "rpc_record_other_money",
    {
      p_group_id: input.groupId,
      p_kind: input.kind,
      p_amount_pkr: Number(input.amountPkr),
      p_transaction_date: input.transactionDate,
      p_reason: input.reason,
      p_reference: input.reference ?? null,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseOtherMoneyRecorded,
  );
}
