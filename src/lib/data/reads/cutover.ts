import { createServerSupabase } from "@/lib/supabase/server";
import type {
  CutoverCycleOption,
  CutoverDraft,
  CutoverLineRow,
  CutoverParticipantOption,
  CutoverPositionOption,
} from "@/types/cutover";
import type { BusinessDate, UUID } from "@/types/domain";

export interface CutoverPageData {
  draft: CutoverDraft | null;
  lines: CutoverLineRow[];
  participants: CutoverParticipantOption[];
  cycles: CutoverCycleOption[];
  positions: CutoverPositionOption[];
}

export async function getCutoverPageData(
  groupId: UUID,
): Promise<CutoverPageData | null> {
  try {
    const supabase = await createServerSupabase();

    const { data: batch, error: batchError } = await supabase
      .from("cutover_batches")
      .select(
        "id, version, status, as_of_date, declared_physical_cash_pkr, input_hash",
      )
      .eq("group_id", groupId)
      .maybeSingle();

    if (batchError) {
      console.error("Cutover batch read failed.", { groupId, code: batchError.code });
      return null;
    }

    const draft: CutoverDraft | null = batch
      ? {
          batchId: batch.id as UUID,
          version: batch.version,
          status: batch.status,
          asOfDate: batch.as_of_date as BusinessDate,
          declaredPhysicalCashPkr: String(batch.declared_physical_cash_pkr),
          inputHash: batch.input_hash,
        }
      : null;

    const lines = draft
      ? await getCutoverLines(groupId, draft.batchId)
      : [];

    const [participants, cycles, positions] = await Promise.all([
      getCutoverParticipants(groupId),
      getCutoverCycles(groupId),
      getCutoverPositions(groupId),
    ]);

    return { draft, lines, participants, cycles, positions };
  } catch (error: unknown) {
    console.error("Cutover page data read failed.", { groupId, error });
    return null;
  }
}

async function getCutoverLines(
  groupId: UUID,
  batchId: UUID,
): Promise<CutoverLineRow[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("cutover_lines")
    .select(
      "id, line_no, kind, participant_id, amount_pkr, effective_date, source_reference, metadata",
    )
    .eq("group_id", groupId)
    .eq("batch_id", batchId)
    .order("line_no", { ascending: true });

  if (error) {
    console.error("Cutover lines read failed.", { groupId, batchId, code: error.code });
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id as UUID,
    lineNo: row.line_no,
    kind: row.kind,
    participantId: row.participant_id as UUID | null,
    amountPkr: String(row.amount_pkr),
    effectiveDate: row.effective_date as BusinessDate,
    sourceReference: row.source_reference,
    metadata:
      typeof row.metadata === "object" && row.metadata !== null && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
  }));
}

async function getCutoverParticipants(
  groupId: UUID,
): Promise<CutoverParticipantOption[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("participants")
    .select("id, person_id, participant_number, people(display_name)")
    .eq("group_id", groupId)
    .is("archived_at", null)
    .order("participant_number");

  if (error) {
    console.error("Cutover participants read failed.", { groupId, code: error.code });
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
        personId: row.person_id as UUID,
        participantNumber: row.participant_number,
        displayName: person.display_name,
      },
    ];
  });
}

async function getCutoverCycles(groupId: UUID): Promise<CutoverCycleOption[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("cycles")
    .select("id, cycle_no, start_date, end_date, status")
    .eq("group_id", groupId)
    .order("cycle_no", { ascending: true });

  if (error) {
    console.error("Cutover cycles read failed.", { groupId, code: error.code });
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id as UUID,
    cycleNo: row.cycle_no,
    startDate: row.start_date as BusinessDate,
    endDate: row.end_date as BusinessDate,
    status: row.status,
  }));
}

async function getCutoverPositions(
  groupId: UUID,
): Promise<CutoverPositionOption[]> {
  const supabase = await createServerSupabase();
  const { data: positions, error: positionsError } = await supabase
    .from("share_positions")
    .select("id, position_code")
    .eq("group_id", groupId)
    .is("archived_at", null)
    .order("position_code");

  if (positionsError) {
    console.error("Cutover positions read failed.", {
      groupId,
      code: positionsError.code,
    });
    return [];
  }

  const results: CutoverPositionOption[] = [];
  for (const position of positions ?? []) {
    const { data: rateRows, error: rateError } = await supabase
      .from("position_rate_periods")
      .select("daily_rate_pkr")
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
      dailyRatePkr: String(rateRows[0].daily_rate_pkr),
    });
  }

  return results;
}
