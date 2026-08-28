import { createServerSupabase } from "@/lib/supabase/server";
import type { BusinessDate, UUID } from "@/types/domain";

export interface ReconciliationReadModel {
  asOfDate: BusinessDate;
  incomingPkr: string;
  outgoingPkr: string;
  cashPkr: string;
  declaredCutoverCashPkr: string | null;
  equationDifferencePkr: string;
  orphanLedgerEntryCount: number;
  ledgerSourceMismatchCount: number;
  orphanDomainRowCount: number;
}

export interface PeriodReportCategory {
  kind: string;
  direction: "in" | "out";
  amountPkr: string;
  entryCount: number;
}

export interface PeriodReportReadModel {
  fromDate: BusinessDate;
  toDate: BusinessDate;
  openingCashPkr: string;
  closingCashPkr: string;
  periodIncomingPkr: string;
  periodOutgoingPkr: string;
  periodNetPkr: string;
  reconciliationDifferencePkr: string;
  categories: PeriodReportCategory[];
  loanOutstandingPkr: string;
  payoutOutstandingPkr: string;
  stillToCollectPkr: string;
}

function parseReconciliation(value: unknown): ReconciliationReadModel | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.asOfDate !== "string" ||
    typeof row.incomingPkr !== "string" ||
    typeof row.outgoingPkr !== "string" ||
    typeof row.cashPkr !== "string" ||
    typeof row.equationDifferencePkr !== "string" ||
    typeof row.orphanLedgerEntryCount !== "number" ||
    typeof row.ledgerSourceMismatchCount !== "number" ||
    typeof row.orphanDomainRowCount !== "number"
  ) {
    return null;
  }

  return {
    asOfDate: row.asOfDate as BusinessDate,
    incomingPkr: row.incomingPkr,
    outgoingPkr: row.outgoingPkr,
    cashPkr: row.cashPkr,
    declaredCutoverCashPkr:
      typeof row.declaredCutoverCashPkr === "string"
        ? row.declaredCutoverCashPkr
        : null,
    equationDifferencePkr: row.equationDifferencePkr,
    orphanLedgerEntryCount: row.orphanLedgerEntryCount,
    ledgerSourceMismatchCount: row.ledgerSourceMismatchCount,
    orphanDomainRowCount: row.orphanDomainRowCount,
  };
}

export function parsePeriodReport(value: unknown): PeriodReportReadModel | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.fromDate !== "string" ||
    typeof row.toDate !== "string" ||
    typeof row.openingCashPkr !== "string" ||
    typeof row.closingCashPkr !== "string" ||
    typeof row.periodIncomingPkr !== "string" ||
    typeof row.periodOutgoingPkr !== "string" ||
    typeof row.periodNetPkr !== "string" ||
    typeof row.reconciliationDifferencePkr !== "string" ||
    !Array.isArray(row.categories) ||
    typeof row.loanOutstandingPkr !== "string" ||
    typeof row.payoutOutstandingPkr !== "string" ||
    typeof row.stillToCollectPkr !== "string"
  ) {
    return null;
  }

  const categories: PeriodReportCategory[] = [];
  for (const category of row.categories) {
    if (typeof category !== "object" || category === null) {
      return null;
    }
    const item = category as Record<string, unknown>;
    if (
      typeof item.kind !== "string" ||
      (item.direction !== "in" && item.direction !== "out") ||
      typeof item.amountPkr !== "string" ||
      typeof item.entryCount !== "number"
    ) {
      return null;
    }
    categories.push({
      kind: item.kind,
      direction: item.direction,
      amountPkr: item.amountPkr,
      entryCount: item.entryCount,
    });
  }

  return {
    fromDate: row.fromDate as BusinessDate,
    toDate: row.toDate as BusinessDate,
    openingCashPkr: row.openingCashPkr,
    closingCashPkr: row.closingCashPkr,
    periodIncomingPkr: row.periodIncomingPkr,
    periodOutgoingPkr: row.periodOutgoingPkr,
    periodNetPkr: row.periodNetPkr,
    reconciliationDifferencePkr: row.reconciliationDifferencePkr,
    categories,
    loanOutstandingPkr: row.loanOutstandingPkr,
    payoutOutstandingPkr: row.payoutOutstandingPkr,
    stillToCollectPkr: row.stillToCollectPkr,
  };
}

export async function getReconciliation(
  groupId: UUID,
  asOfDate: BusinessDate,
): Promise<ReconciliationReadModel> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("get_reconciliation", {
      p_group_id: groupId,
      p_as_of_date: asOfDate,
    });

    if (error) {
      console.error("Reconciliation read failed.", {
        groupId,
        asOfDate,
        message: error.message,
      });
      throw new Error("Reconciliation could not be loaded.");
    }

    const parsed = parseReconciliation(data);
    if (!parsed) {
      throw new Error("Reconciliation response was invalid.");
    }

    return parsed;
  } catch (error: unknown) {
    console.error("Reconciliation reader failed.", { groupId, asOfDate, error });
    throw error instanceof Error
      ? error
      : new Error("Reconciliation could not be loaded.");
  }
}

export async function getPeriodReport(
  groupId: UUID,
  fromDate: BusinessDate,
  toDate: BusinessDate,
): Promise<PeriodReportReadModel> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("get_period_report", {
      p_group_id: groupId,
      p_from_date: fromDate,
      p_to_date: toDate,
    });

    if (error) {
      console.error("Period report read failed.", {
        groupId,
        fromDate,
        toDate,
        message: error.message,
      });
      throw new Error("Period report could not be loaded.");
    }

    const parsed = parsePeriodReport(data);
    if (!parsed) {
      throw new Error("Period report response was invalid.");
    }

    return parsed;
  } catch (error: unknown) {
    console.error("Period report reader failed.", {
      groupId,
      fromDate,
      toDate,
      error,
    });
    throw error instanceof Error
      ? error
      : new Error("Period report could not be loaded.");
  }
}
