import { createServerSupabase } from "@/lib/supabase/server";
import { karachiToday } from "@/lib/dates/business-date";
import type { BusinessDate, UUID } from "@/types/domain";

export interface CurrentCashRead {
  incomingPkr: string;
  outgoingPkr: string;
  cashPkr: string;
}

export interface TodayActivityItem {
  entryId: UUID;
  entryNo: number;
  kind: string;
  direction: "in" | "out";
  amountPkr: string;
  transactionDate: BusinessDate;
  description: string;
  createdAt: string;
}

export async function getCurrentCash(
  groupId: UUID,
): Promise<CurrentCashRead | null> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("get_current_cash", {
      p_group_id: groupId,
    });

    if (error) {
      console.error("Current cash read failed.", { groupId, code: error.code });
      return null;
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") {
      return null;
    }

    const cash = row as Record<string, unknown>;
    if (
      typeof cash.incoming_pkr !== "number" &&
      typeof cash.incoming_pkr !== "string"
    ) {
      return null;
    }

    return {
      incomingPkr: String(cash.incoming_pkr),
      outgoingPkr: String(cash.outgoing_pkr),
      cashPkr: String(cash.cash_pkr),
    };
  } catch (error: unknown) {
    console.error("Current cash reader failed.", { groupId, error });
    return null;
  }
}

export async function getTodayActivity(
  groupId: UUID,
  businessDate: BusinessDate = karachiToday(),
): Promise<TodayActivityItem[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("get_today_activity", {
      p_group_id: groupId,
      p_business_date: businessDate,
    });

    if (error) {
      console.error("Today activity read failed.", {
        groupId,
        code: error.code,
      });
      return [];
    }

    return (data ?? []).flatMap((row) => {
      if (
        typeof row.entry_id !== "string" ||
        typeof row.entry_no !== "number" ||
        typeof row.kind !== "string" ||
        (row.direction !== "in" && row.direction !== "out") ||
        (typeof row.amount_pkr !== "number" && typeof row.amount_pkr !== "string") ||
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
          kind: row.kind,
          direction: row.direction,
          amountPkr: String(row.amount_pkr),
          transactionDate: row.transaction_date as BusinessDate,
          description: row.description,
          createdAt: row.created_at,
        },
      ];
    });
  } catch (error: unknown) {
    console.error("Today activity reader failed.", { groupId, error });
    return [];
  }
}
