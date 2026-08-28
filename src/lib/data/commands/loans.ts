import { callRpc } from "@/lib/data/rpc/callRpc";
import type {
  CreateBorrowerInput,
  IssueLoanInput,
  RecordLoanRepaymentInput,
} from "@/schemas/loan";
import type { ActionResult } from "@/types/actions";
import type { UUID } from "@/types/domain";

export interface BorrowerCreated {
  borrowerId: UUID;
  personId: UUID;
  replayed: boolean;
}

export interface LoanIssued {
  loanId: UUID;
  ledgerEntryId: UUID;
  principalPkr: string;
  cashAfterPkr: string;
  replayed: boolean;
}

export interface LoanRepaymentRecorded {
  repaymentId: UUID;
  ledgerEntryId: UUID;
  loanId: UUID;
  outstandingAfterPkr: string;
  status: string;
  cashAfterPkr: string;
  replayed: boolean;
}

function parseBorrowerCreated(value: unknown): BorrowerCreated | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.borrowerId !== "string" ||
    typeof row.personId !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }
  return {
    borrowerId: row.borrowerId as UUID,
    personId: row.personId as UUID,
    replayed: row.replayed,
  };
}

function parseLoanIssued(value: unknown): LoanIssued | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.loanId !== "string" ||
    typeof row.ledgerEntryId !== "string" ||
    typeof row.principalPkr !== "string" ||
    typeof row.cashAfterPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }
  return {
    loanId: row.loanId as UUID,
    ledgerEntryId: row.ledgerEntryId as UUID,
    principalPkr: row.principalPkr,
    cashAfterPkr: row.cashAfterPkr,
    replayed: row.replayed,
  };
}

function parseLoanRepayment(value: unknown): LoanRepaymentRecorded | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.repaymentId !== "string" ||
    typeof row.ledgerEntryId !== "string" ||
    typeof row.loanId !== "string" ||
    typeof row.outstandingAfterPkr !== "string" ||
    typeof row.status !== "string" ||
    typeof row.cashAfterPkr !== "string" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }
  return {
    repaymentId: row.repaymentId as UUID,
    ledgerEntryId: row.ledgerEntryId as UUID,
    loanId: row.loanId as UUID,
    outstandingAfterPkr: row.outstandingAfterPkr,
    status: row.status,
    cashAfterPkr: row.cashAfterPkr,
    replayed: row.replayed,
  };
}

export async function createBorrowerCommand(
  input: CreateBorrowerInput,
): Promise<ActionResult<BorrowerCreated>> {
  return callRpc(
    "rpc_create_borrower",
    {
      p_group_id: input.groupId,
      p_kind: input.kind,
      p_participant_id: input.participantId ?? null,
      p_display_name: input.displayName ?? null,
      p_phone_e164: input.phoneE164 ?? null,
      p_notes: input.notes ?? null,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseBorrowerCreated,
  );
}

export async function issueLoanCommand(
  input: IssueLoanInput,
): Promise<ActionResult<LoanIssued>> {
  return callRpc(
    "rpc_issue_loan",
    {
      p_group_id: input.groupId,
      p_borrower_id: input.borrowerId,
      p_loan_number: input.loanNumber,
      p_principal_pkr: Number(input.principalPkr),
      p_disbursed_on: input.disbursedOn,
      p_notes: input.notes ?? null,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseLoanIssued,
  );
}

export async function recordLoanRepaymentCommand(
  input: RecordLoanRepaymentInput,
): Promise<ActionResult<LoanRepaymentRecorded>> {
  return callRpc(
    "rpc_record_loan_repayment",
    {
      p_group_id: input.groupId,
      p_loan_id: input.loanId,
      p_amount_pkr: Number(input.amountPkr),
      p_transaction_date: input.transactionDate,
      p_reference: input.reference ?? null,
      p_notes: input.notes ?? null,
      p_idempotency_key: input.idempotencyKey,
    } as never,
    parseLoanRepayment,
  );
}
