/**
 * Fixed monthly obligation per cycle: daily rate × 30 whole PKR.
 * Actual cycle calendar length affects expected-by-date only (Phase 3.2).
 */
export function calculateCycleObligationPkr(dailyRatePkr: string): string {
  return (BigInt(dailyRatePkr) * 30n).toString();
}
