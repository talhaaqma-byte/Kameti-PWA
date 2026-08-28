import type { BusinessDate, UUID } from "@/types/domain";

type FilterValue = boolean | number | string | null | undefined;
type QueryFilters = Readonly<Record<string, FilterValue>>;

function normalizeFilters(
  filters: QueryFilters = {},
): Readonly<Record<string, Exclude<FilterValue, undefined>>> {
  const entries = Object.entries(filters)
    .filter((entry): entry is [string, Exclude<FilterValue, undefined>] => {
      return entry[1] !== undefined;
    })
    .sort(([left], [right]) => left.localeCompare(right));

  return Object.freeze(Object.fromEntries(entries));
}

export const queryKeys = Object.freeze({
  membership: (userId: UUID) => ["membership", userId] as const,
  group: (groupId: UUID) => ["group", groupId] as const,
  memberships: (groupId: UUID) => ["memberships", groupId] as const,
  currentCash: (groupId: UUID) => ["cash", groupId] as const,
  todayActivity: (groupId: UUID, date: BusinessDate) =>
    ["todayActivity", groupId, date] as const,
  people: (groupId: UUID, filters: QueryFilters = {}) =>
    ["people", groupId, normalizeFilters(filters)] as const,
  participant: (groupId: UUID, participantId: UUID) =>
    ["participant", groupId, participantId] as const,
  participantProgress: (
    groupId: UUID,
    participantId: UUID,
    asOfDate: BusinessDate,
  ) =>
    [
      "participantProgress",
      groupId,
      participantId,
      asOfDate,
    ] as const,
  cycles: (groupId: UUID) => ["cycles", groupId] as const,
  cycle: (groupId: UUID, cycleId: UUID) =>
    ["cycle", groupId, cycleId] as const,
  positions: (groupId: UUID) => ["positions", groupId] as const,
  position: (groupId: UUID, positionId: UUID) =>
    ["position", groupId, positionId] as const,
  contributions: (groupId: UUID, filters: QueryFilters = {}) =>
    ["contributions", groupId, normalizeFilters(filters)] as const,
  awards: (groupId: UUID, filters: QueryFilters = {}) =>
    ["awards", groupId, normalizeFilters(filters)] as const,
  award: (groupId: UUID, awardId: UUID) =>
    ["award", groupId, awardId] as const,
  borrowers: (groupId: UUID) => ["borrowers", groupId] as const,
  loans: (groupId: UUID, filters: QueryFilters = {}) =>
    ["loans", groupId, normalizeFilters(filters)] as const,
  ledger: (groupId: UUID, filters: QueryFilters = {}) =>
    ["ledger", groupId, normalizeFilters(filters)] as const,
  report: (
    groupId: UUID,
    fromDate: BusinessDate,
    toDate: BusinessDate,
  ) => ["report", groupId, fromDate, toDate] as const,
  reconciliation: (groupId: UUID, asOfDate: BusinessDate) =>
    ["reconciliation", groupId, asOfDate] as const,
  cutover: (groupId: UUID) => ["cutover", groupId] as const,
});

export function isGroupQueryKey(
  queryKey: readonly unknown[],
  groupId: UUID,
): boolean {
  return queryKey.includes(groupId);
}
