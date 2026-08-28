import { createServerSupabase } from "@/lib/supabase/server";
import type { LedgerKind } from "@/schemas/ledger";
import type { BusinessDate, UUID } from "@/types/domain";

export interface LedgerListItem {
  entryId: UUID;
  entryNo: number;
  kind: LedgerKind;
  direction: "in" | "out";
  amountPkr: string;
  transactionDate: BusinessDate;
  description: string;
  createdAt: string;
  contributionId: UUID | null;
  loanId: UUID | null;
  loanRepaymentId: UUID | null;
  payoutId: UUID | null;
  otherTransactionId: UUID | null;
  reversalId: UUID | null;
}

export interface LedgerPageResult {
  entries: LedgerListItem[];
  nextCursor: { date: BusinessDate; entryNo: number } | null;
}

export interface LedgerReversalLink {
  reversalId: UUID;
  originalEntryId: UUID;
  reversalEntryId: UUID;
  reason: string;
  replacementIdempotencyKey: UUID | null;
  replacementEntryId: UUID | null;
  createdAt: string;
}

export interface LedgerEntryDetail {
  entryId: UUID;
  entryNo: number;
  kind: LedgerKind;
  direction: "in" | "out";
  amountPkr: string;
  transactionDate: BusinessDate;
  description: string;
  createdAt: string;
  contributionId: UUID | null;
  loanId: UUID | null;
  loanRepaymentId: UUID | null;
  payoutId: UUID | null;
  otherTransactionId: UUID | null;
  reversalId: UUID | null;
  isReversed: boolean;
  isReversalEntry: boolean;
  canReverse: boolean;
  reversalReason: string | null;
  chain: LedgerReversalLink | null;
}

export interface OtherTransactionRow {
  id: UUID;
  kind: "income" | "expense";
  amountPkr: string;
  transactionDate: BusinessDate;
  reason: string;
  reference: string | null;
  ledgerEntryId: UUID;
  createdAt: string;
}

const LEDGER_KIND_LABELS: Record<LedgerKind, string> = {
  contribution: "Contribution",
  loan_disbursement: "Loan disbursement",
  loan_repayment: "Loan repayment",
  award_payout: "Award payout",
  other_income: "Other income",
  other_expense: "Other expense",
  cutover_cash: "Cutover cash",
  reversal: "Reversal",
};

export function ledgerKindLabel(kind: string): string {
  if (kind in LEDGER_KIND_LABELS) {
    return LEDGER_KIND_LABELS[kind as LedgerKind];
  }
  return kind;
}

export function isReversibleLedgerKind(kind: LedgerKind): boolean {
  return (
    kind !== "reversal" &&
    kind !== "cutover_cash"
  );
}

export async function getLedgerPage(
  groupId: UUID,
  fromDate: BusinessDate,
  toDate: BusinessDate,
  kinds?: LedgerKind[],
  cursor?: { date: BusinessDate; entryNo: number },
  limit = 50,
): Promise<LedgerPageResult> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("get_ledger", {
      p_group_id: groupId,
      p_from_date: fromDate,
      p_to_date: toDate,
      p_kinds: kinds && kinds.length > 0 ? kinds : undefined,
      p_cursor_date: cursor?.date,
      p_cursor_entry_no: cursor?.entryNo,
      p_limit: limit,
    });

    if (error) {
      console.error("Ledger page read failed.", {
        groupId,
        code: error.code,
      });
      return { entries: [], nextCursor: null };
    }

    const entries: LedgerListItem[] = (data ?? []).flatMap((row) => {
      if (
        typeof row.entry_id !== "string" ||
        typeof row.entry_no !== "number" ||
        typeof row.kind !== "string" ||
        (row.direction !== "in" && row.direction !== "out") ||
        (typeof row.amount_pkr !== "number" &&
          typeof row.amount_pkr !== "string") ||
        typeof row.transaction_date !== "string" ||
        typeof row.description !== "string" ||
        typeof row.created_at !== "string"
      ) {
        return [];
      }

      return [
        {
          entryId: row.entry_id as UUID,
          entryNo: row.entry_no,
          kind: row.kind as LedgerKind,
          direction: row.direction,
          amountPkr: String(row.amount_pkr),
          transactionDate: row.transaction_date as BusinessDate,
          description: row.description,
          createdAt: row.created_at,
          contributionId:
            typeof row.contribution_id === "string"
              ? (row.contribution_id as UUID)
              : null,
          loanId:
            typeof row.loan_id === "string" ? (row.loan_id as UUID) : null,
          loanRepaymentId:
            typeof row.loan_repayment_id === "string"
              ? (row.loan_repayment_id as UUID)
              : null,
          payoutId:
            typeof row.payout_id === "string" ? (row.payout_id as UUID) : null,
          otherTransactionId:
            typeof row.other_transaction_id === "string"
              ? (row.other_transaction_id as UUID)
              : null,
          reversalId:
            typeof row.reversal_id === "string"
              ? (row.reversal_id as UUID)
              : null,
        },
      ];
    });

    const last = entries[entries.length - 1];
    const nextCursor =
      entries.length >= limit && last
        ? { date: last.transactionDate, entryNo: last.entryNo }
        : null;

    return { entries, nextCursor };
  } catch (error: unknown) {
    console.error("Ledger page reader failed.", { groupId, error });
    return { entries: [], nextCursor: null };
  }
}

export async function getLedgerEntryDetail(
  groupId: UUID,
  entryId: UUID,
): Promise<LedgerEntryDetail | null> {
  try {
    const supabase = await createServerSupabase();
    const { data: entry, error: entryError } = await supabase
      .from("ledger_entries")
      .select(
        "id, entry_no, kind, direction, amount_pkr, transaction_date, description, created_at, contribution_id, loan_id, loan_repayment_id, payout_id, other_transaction_id, reversal_id",
      )
      .eq("group_id", groupId)
      .eq("id", entryId)
      .maybeSingle();

    if (entryError) {
      console.error("Ledger entry detail failed.", {
        groupId,
        entryId,
        code: entryError.code,
      });
      return null;
    }

    if (!entry) {
      return null;
    }

    const { data: reversals, error: reversalError } = await supabase
      .from("ledger_reversals")
      .select(
        "id, original_entry_id, reversal_entry_id, reason, replacement_idempotency_key, created_at",
      )
      .eq("group_id", groupId)
      .or(
        `original_entry_id.eq.${entryId},reversal_entry_id.eq.${entryId}`,
      );

    if (reversalError) {
      console.error("Ledger reversal chain failed.", {
        groupId,
        entryId,
        code: reversalError.code,
      });
      return null;
    }

    const reversalRow = reversals?.[0] ?? null;
    let replacementEntryId: UUID | null = null;

    if (
      reversalRow &&
      typeof reversalRow.replacement_idempotency_key === "string"
    ) {
      const { data: replacementEntry, error: replacementError } =
        await supabase
          .from("ledger_entries")
          .select("id")
          .eq("group_id", groupId)
          .eq("idempotency_key", reversalRow.replacement_idempotency_key)
          .maybeSingle();

      if (replacementError) {
        console.error("Replacement ledger lookup failed.", {
          groupId,
          entryId,
          code: replacementError.code,
        });
      } else if (replacementEntry?.id) {
        replacementEntryId = replacementEntry.id as UUID;
      }
    }

    const chain: LedgerReversalLink | null = reversalRow
      ? {
          reversalId: reversalRow.id as UUID,
          originalEntryId: reversalRow.original_entry_id as UUID,
          reversalEntryId: reversalRow.reversal_entry_id as UUID,
          reason: reversalRow.reason,
          replacementIdempotencyKey:
            typeof reversalRow.replacement_idempotency_key === "string"
              ? (reversalRow.replacement_idempotency_key as UUID)
              : null,
          replacementEntryId,
          createdAt: reversalRow.created_at,
        }
      : null;

    const kind = entry.kind as LedgerKind;
    const isReversalEntry = kind === "reversal";
    const isReversed =
      chain !== null && chain.originalEntryId === entryId;

    return {
      entryId: entry.id as UUID,
      entryNo: entry.entry_no,
      kind,
      direction: entry.direction,
      amountPkr: String(entry.amount_pkr),
      transactionDate: entry.transaction_date as BusinessDate,
      description: entry.description,
      createdAt: entry.created_at,
      contributionId: (entry.contribution_id as UUID | null) ?? null,
      loanId: (entry.loan_id as UUID | null) ?? null,
      loanRepaymentId: (entry.loan_repayment_id as UUID | null) ?? null,
      payoutId: (entry.payout_id as UUID | null) ?? null,
      otherTransactionId:
        (entry.other_transaction_id as UUID | null) ?? null,
      reversalId: (entry.reversal_id as UUID | null) ?? null,
      isReversed,
      isReversalEntry,
      canReverse: isReversibleLedgerKind(kind) && !isReversed,
      reversalReason: isReversed ? (chain?.reason ?? null) : null,
      chain,
    };
  } catch (error: unknown) {
    console.error("Ledger entry detail reader failed.", {
      groupId,
      entryId,
      error,
    });
    return null;
  }
}

export async function listRecentOtherTransactions(
  groupId: UUID,
  limit = 20,
): Promise<OtherTransactionRow[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("other_transactions")
      .select(
        "id, kind, amount_pkr, transaction_date, reason, reference, ledger_entry_id, created_at",
      )
      .eq("group_id", groupId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      console.error("Other transactions list failed.", {
        groupId,
        code: error.code,
      });
      return [];
    }

    return (data ?? []).flatMap((row) => {
      if (
        typeof row.id !== "string" ||
        (row.kind !== "income" && row.kind !== "expense") ||
        (typeof row.amount_pkr !== "number" &&
          typeof row.amount_pkr !== "string") ||
        typeof row.transaction_date !== "string" ||
        typeof row.reason !== "string" ||
        typeof row.ledger_entry_id !== "string" ||
        typeof row.created_at !== "string"
      ) {
        return [];
      }

      return [
        {
          id: row.id as UUID,
          kind: row.kind,
          amountPkr: String(row.amount_pkr),
          transactionDate: row.transaction_date as BusinessDate,
          reason: row.reason,
          reference:
            typeof row.reference === "string" ? row.reference : null,
          ledgerEntryId: row.ledger_entry_id as UUID,
          createdAt: row.created_at,
        },
      ];
    });
  } catch (error: unknown) {
    console.error("Other transactions reader failed.", { groupId, error });
    return [];
  }
}
