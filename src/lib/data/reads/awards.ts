import { createServerSupabase } from "@/lib/supabase/server";
import { calculateRemainingEntitlement } from "@/lib/domain/award-preview";
import type { BusinessDate, UUID } from "@/types/domain";

export interface AwardPositionOption {
  id: UUID;
  positionCode: string;
  dailyRatePkr: string;
  status: string;
  awardedCycleId: UUID | null;
}

export interface AwardBeneficiaryRow {
  id: UUID;
  personId: UUID;
  participantId: UUID;
  displayName: string;
  entitlementPkr: string;
  paidPkr: string;
  remainingPkr: string;
}

export interface AwardPayoutRow {
  id: UUID;
  beneficiaryId: UUID;
  beneficiaryName: string;
  amountPkr: string;
  transactionDate: BusinessDate;
  reference: string | null;
  createdAt: string;
}

export interface AwardDetail {
  id: UUID;
  cycleId: UUID;
  cycleNo: number;
  confirmedOn: BusinessDate;
  status: string;
  totalEntitlementPkr: string;
  totalPaidPkr: string;
  notes: string | null;
  positions: Array<{ id: UUID; positionCode: string; cycleRatePkr: string }>;
  beneficiaries: AwardBeneficiaryRow[];
  payouts: AwardPayoutRow[];
}

export interface CycleAwardSummary {
  awardId: UUID | null;
  cycleId: UUID;
  cycleNo: number;
}

export interface AwardListItem {
  id: UUID;
  cycleId: UUID;
  cycleNo: number;
  status: string;
  confirmedOn: BusinessDate;
}

export async function listAwardsForGroup(
  groupId: UUID,
): Promise<AwardListItem[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("awards")
      .select("id, cycle_id, confirmed_on, status, cycles(cycle_no)")
      .eq("group_id", groupId)
      .order("confirmed_on", { ascending: false });

    if (error) {
      console.error("Awards list read failed.", { groupId, code: error.code });
      return [];
    }

    return (data ?? []).flatMap((row) => {
      const cycle = row.cycles;
      const cycleNo =
        cycle && !Array.isArray(cycle) && typeof cycle.cycle_no === "number"
          ? cycle.cycle_no
          : null;
      if (cycleNo === null) {
        return [];
      }
      return [
        {
          id: row.id as UUID,
          cycleId: row.cycle_id as UUID,
          cycleNo,
          status: row.status,
          confirmedOn: row.confirmed_on as BusinessDate,
        },
      ];
    });
  } catch (error: unknown) {
    console.error("Awards list reader failed.", { groupId, error });
    return [];
  }
}

export async function getUnawardedPositions(
  groupId: UUID,
): Promise<AwardPositionOption[]> {
  try {
    const supabase = await createServerSupabase();
    const { data: positions, error } = await supabase
      .from("share_positions")
      .select("id, position_code, status, awarded_cycle_id")
      .eq("group_id", groupId)
      .is("archived_at", null)
      .order("position_code");

    if (error) {
      console.error("Award positions read failed.", { groupId, code: error.code });
      return [];
    }

    const results: AwardPositionOption[] = [];
    for (const position of positions ?? []) {
      const { data: rates, error: rateError } = await supabase
        .from("position_rate_periods")
        .select("daily_rate_pkr")
        .eq("group_id", groupId)
        .eq("position_id", position.id)
        .order("from_cycle_no", { ascending: false })
        .limit(1);

      if (rateError || !rates?.[0]) {
        continue;
      }

      results.push({
        id: position.id as UUID,
        positionCode: position.position_code,
        dailyRatePkr: String(rates[0].daily_rate_pkr),
        status: position.status,
        awardedCycleId: position.awarded_cycle_id as UUID | null,
      });
    }

    return results;
  } catch (error: unknown) {
    console.error("Unawarded positions reader failed.", { groupId, error });
    return [];
  }
}

export async function getAwardForCycle(
  groupId: UUID,
  cycleId: UUID,
): Promise<{ id: UUID } | null> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("awards")
      .select("id")
      .eq("group_id", groupId)
      .eq("cycle_id", cycleId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }
    return { id: data.id as UUID };
  } catch (error: unknown) {
    console.error("Award for cycle read failed.", { groupId, cycleId, error });
    return null;
  }
}

export async function getAwardDetail(
  groupId: UUID,
  awardId: UUID,
): Promise<AwardDetail | null> {
  try {
    const supabase = await createServerSupabase();
    const { data: award, error } = await supabase
      .from("awards")
      .select(
        "id, cycle_id, confirmed_on, status, total_entitlement_pkr, notes, cycles(cycle_no)",
      )
      .eq("group_id", groupId)
      .eq("id", awardId)
      .maybeSingle();

    if (error || !award) {
      console.error("Award detail read failed.", {
        groupId,
        awardId,
        code: error?.code,
      });
      return null;
    }

    const cycle = award.cycles;
    const cycleNo =
      cycle && !Array.isArray(cycle) && typeof cycle.cycle_no === "number"
        ? cycle.cycle_no
        : 0;

    const { data: positions } = await supabase
      .from("award_positions")
      .select("position_id, cycle_rate_pkr, share_positions(position_code)")
      .eq("group_id", groupId)
      .eq("award_id", awardId);

    const positionRows = (positions ?? []).flatMap((row) => {
      const share = row.share_positions;
      const code =
        share && !Array.isArray(share) && typeof share.position_code === "string"
          ? share.position_code
          : "—";
      return [
        {
          id: row.position_id as UUID,
          positionCode: code,
          cycleRatePkr: String(row.cycle_rate_pkr),
        },
      ];
    });

    const { data: beneficiaries } = await supabase
      .from("award_beneficiaries")
      .select(
        "id, person_id, participant_id, entitlement_pkr, people(display_name)",
      )
      .eq("group_id", groupId)
      .eq("award_id", awardId);

    const beneficiaryRows: AwardBeneficiaryRow[] = [];
    let totalPaid = 0n;

    for (const beneficiary of beneficiaries ?? []) {
      const { data: payouts } = await supabase
        .from("payouts")
        .select("amount_pkr")
        .eq("group_id", groupId)
        .eq("award_beneficiary_id", beneficiary.id);

      const paid = (payouts ?? []).reduce(
        (sum, row) => sum + BigInt(row.amount_pkr),
        0n,
      );
      totalPaid += paid;
      const entitlement = String(beneficiary.entitlement_pkr);
      const paidPkr = paid.toString();
      const person = beneficiary.people;
      const displayName =
        person && !Array.isArray(person) && typeof person.display_name === "string"
          ? person.display_name
          : "Beneficiary";

      beneficiaryRows.push({
        id: beneficiary.id as UUID,
        personId: beneficiary.person_id as UUID,
        participantId: beneficiary.participant_id as UUID,
        displayName,
        entitlementPkr: entitlement,
        paidPkr,
        remainingPkr: calculateRemainingEntitlement(entitlement, paidPkr),
      });
    }

    const { data: payoutRows } = await supabase
      .from("payouts")
      .select(
        "id, award_beneficiary_id, amount_pkr, transaction_date, reference, created_at, award_beneficiaries(people(display_name))",
      )
      .eq("group_id", groupId)
      .in(
        "award_beneficiary_id",
        beneficiaryRows.map((row) => row.id),
      )
      .order("transaction_date", { ascending: true });

    const payouts: AwardPayoutRow[] = (payoutRows ?? []).flatMap((row) => {
      const link = row.award_beneficiaries;
      let name = "Beneficiary";
      if (link && !Array.isArray(link)) {
        const person = link.people;
        if (person && !Array.isArray(person) && typeof person.display_name === "string") {
          name = person.display_name;
        }
      }
      return [
        {
          id: row.id as UUID,
          beneficiaryId: row.award_beneficiary_id as UUID,
          beneficiaryName: name,
          amountPkr: String(row.amount_pkr),
          transactionDate: row.transaction_date as BusinessDate,
          reference: row.reference,
          createdAt: row.created_at,
        },
      ];
    });

    return {
      id: award.id as UUID,
      cycleId: award.cycle_id as UUID,
      cycleNo,
      confirmedOn: award.confirmed_on as BusinessDate,
      status: award.status,
      totalEntitlementPkr: String(award.total_entitlement_pkr),
      totalPaidPkr: totalPaid.toString(),
      notes: award.notes,
      positions: positionRows,
      beneficiaries: beneficiaryRows,
      payouts,
    };
  } catch (error: unknown) {
    console.error("Award detail reader failed.", { groupId, awardId, error });
    return null;
  }
}
