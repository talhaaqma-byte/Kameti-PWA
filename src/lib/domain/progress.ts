import type { BusinessDate } from "@/types/domain";

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function inclusiveDaysBetween(
  startDate: BusinessDate,
  endDate: BusinessDate,
): number {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  const millisecondsPerDay = 86_400_000;
  return Math.floor((end.getTime() - start.getTime()) / millisecondsPerDay) + 1;
}

/**
 * Normalized expected obligation by an as-of business date.
 * Uses floor(obligation × elapsed inclusive days / cycle inclusive days),
 * clamped to [0, obligation].
 */
export function calculateExpectedByDatePkr(
  obligationPkr: string,
  cycleStartDate: BusinessDate,
  cycleEndDate: BusinessDate,
  asOfDate: BusinessDate,
): string {
  const obligation = BigInt(obligationPkr);

  if (asOfDate < cycleStartDate) {
    return "0";
  }

  const cycleDays = BigInt(inclusiveDaysBetween(cycleStartDate, cycleEndDate));
  if (cycleDays <= 0n) {
    return "0";
  }

  const effectiveAsOf = asOfDate > cycleEndDate ? cycleEndDate : asOfDate;
  const elapsedDays = BigInt(
    inclusiveDaysBetween(cycleStartDate, effectiveAsOf),
  );
  const expected = (obligation * elapsedDays) / cycleDays;

  if (expected > obligation) {
    return obligation.toString();
  }

  if (expected < 0n) {
    return "0";
  }

  return expected.toString();
}

export function calculateAheadBehindPkr(
  allocatedPkr: string,
  expectedByDatePkr: string,
): { aheadPkr: string; behindPkr: string } {
  const allocated = BigInt(allocatedPkr);
  const expected = BigInt(expectedByDatePkr);

  if (allocated >= expected) {
    return {
      aheadPkr: (allocated - expected).toString(),
      behindPkr: "0",
    };
  }

  return {
    aheadPkr: "0",
    behindPkr: (expected - allocated).toString(),
  };
}

export function calculateUnpaidPkr(
  obligationPkr: string,
  allocatedPkr: string,
): string {
  const obligation = BigInt(obligationPkr);
  const allocated = BigInt(allocatedPkr);
  const unpaid = obligation - allocated;
  return unpaid > 0n ? unpaid.toString() : "0";
}
