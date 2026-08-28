import { createServerSupabase } from "@/lib/supabase/server";
import type { BusinessDate, UUID } from "@/types/domain";

export interface CycleRow {
  id: UUID;
  cycleNo: number;
  startDate: BusinessDate;
  endDate: BusinessDate;
  status: "planned" | "active" | "closed" | "cancelled";
  version: number;
}

export interface GroupSetupRow {
  id: UUID;
  name: string;
  fullShareDailyPkr: string;
  cycleCount: number;
  status: "draft" | "cutover_ready" | "active" | "archived";
  version: number;
}

export interface ParticipantSummaryRow {
  id: UUID;
  participantNumber: string;
  displayName: string;
  enrolledFromCycleNo: number;
}

export interface ParticipantDetailRow extends ParticipantSummaryRow {
  personId: UUID;
  phoneE164: string | null;
}

export interface SharePositionRow {
  id: UUID;
  positionCode: string;
  status: string;
  startsCycleNo: number;
  dailyRatePkr: string;
  awardedCycleId: UUID | null;
}

export async function getGroupSetup(groupId: UUID): Promise<GroupSetupRow | null> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("kameti_groups")
      .select("id, name, full_share_daily_pkr, cycle_count, status, version")
      .eq("id", groupId)
      .maybeSingle();

    if (error || !data) {
      console.error("Group setup read failed.", { groupId, code: error?.code });
      return null;
    }

    return {
      id: data.id as UUID,
      name: data.name,
      fullShareDailyPkr: String(data.full_share_daily_pkr),
      cycleCount: data.cycle_count,
      status: data.status,
      version: data.version,
    };
  } catch (error: unknown) {
    console.error("Group setup reader failed.", { groupId, error });
    return null;
  }
}

export async function getCycles(groupId: UUID): Promise<CycleRow[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("cycles")
      .select("id, cycle_no, start_date, end_date, status, version")
      .eq("group_id", groupId)
      .order("cycle_no", { ascending: true });

    if (error) {
      console.error("Cycles read failed.", { groupId, code: error.code });
      return [];
    }

    return (data ?? []).map((row) => ({
      id: row.id as UUID,
      cycleNo: row.cycle_no,
      startDate: row.start_date as BusinessDate,
      endDate: row.end_date as BusinessDate,
      status: row.status,
      version: row.version,
    }));
  } catch (error: unknown) {
    console.error("Cycles reader failed.", { groupId, error });
    return [];
  }
}

export async function getParticipants(
  groupId: UUID,
): Promise<ParticipantSummaryRow[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("participants")
      .select("id, participant_number, enrolled_from_cycle_no, people(display_name)")
      .eq("group_id", groupId)
      .is("archived_at", null)
      .order("participant_number");

    if (error) {
      console.error("Participants read failed.", { groupId, code: error.code });
      return [];
    }

    return (data ?? []).flatMap((row) => {
      const person = row.people;
      if (!person || Array.isArray(person) || typeof person.display_name !== "string") {
        return [];
      }

      return [
        {
          id: row.id as UUID,
          participantNumber: row.participant_number,
          displayName: person.display_name,
          enrolledFromCycleNo: row.enrolled_from_cycle_no,
        },
      ];
    });
  } catch (error: unknown) {
    console.error("Participants reader failed.", { groupId, error });
    return [];
  }
}

export async function getParticipantDetail(
  groupId: UUID,
  participantId: UUID,
): Promise<ParticipantDetailRow | null> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("participants")
      .select(
        "id, person_id, participant_number, enrolled_from_cycle_no, people(display_name, phone_e164)",
      )
      .eq("group_id", groupId)
      .eq("id", participantId)
      .maybeSingle();

    if (error || !data) {
      console.error("Participant detail read failed.", {
        groupId,
        participantId,
        code: error?.code,
      });
      return null;
    }

    const person = data.people;
    if (!person || Array.isArray(person) || typeof person.display_name !== "string") {
      return null;
    }

    return {
      id: data.id as UUID,
      personId: data.person_id as UUID,
      participantNumber: data.participant_number,
      displayName: person.display_name,
      phoneE164:
        typeof person.phone_e164 === "string" ? person.phone_e164 : null,
      enrolledFromCycleNo: data.enrolled_from_cycle_no,
    };
  } catch (error: unknown) {
    console.error("Participant detail reader failed.", {
      groupId,
      participantId,
      error,
    });
    return null;
  }
}

export async function getSharePositionsForParticipant(
  groupId: UUID,
  participantId: UUID,
): Promise<SharePositionRow[]> {
  try {
    const supabase = await createServerSupabase();
    const { data: positions, error: positionsError } = await supabase
      .from("share_positions")
      .select(
        "id, position_code, status, starts_cycle_no, awarded_cycle_id, initial_owner_participant_id",
      )
      .eq("group_id", groupId)
      .is("archived_at", null)
      .order("position_code");

    if (positionsError) {
      console.error("Share positions read failed.", {
        groupId,
        code: positionsError.code,
      });
      return [];
    }

    const ownedPositionIds = new Set<string>();
    const { data: ownershipRows, error: ownershipError } = await supabase
      .from("share_ownership_periods")
      .select("position_id")
      .eq("group_id", groupId)
      .eq("participant_id", participantId);

    if (ownershipError) {
      console.error("Ownership read failed.", {
        groupId,
        code: ownershipError.code,
      });
      return [];
    }

    for (const row of ownershipRows ?? []) {
      ownedPositionIds.add(row.position_id);
    }

    const relevant = (positions ?? []).filter(
      (row) =>
        ownedPositionIds.has(row.id) ||
        row.initial_owner_participant_id === participantId,
    );

    const results: SharePositionRow[] = [];
    for (const position of relevant) {
      const { data: rateRows, error: rateError } = await supabase
        .from("position_rate_periods")
        .select("daily_rate_pkr, from_cycle_no")
        .eq("group_id", groupId)
        .eq("position_id", position.id)
        .order("from_cycle_no", { ascending: false })
        .limit(1);

      if (rateError || !rateRows?.[0]) {
        continue;
      }

      results.push({
        id: position.id as UUID,
        positionCode: position.position_code,
        status: position.status,
        startsCycleNo: position.starts_cycle_no,
        dailyRatePkr: String(rateRows[0].daily_rate_pkr),
        awardedCycleId: position.awarded_cycle_id as UUID | null,
      });
    }

    return results;
  } catch (error: unknown) {
    console.error("Share positions reader failed.", {
      groupId,
      participantId,
      error,
    });
    return [];
  }
}
